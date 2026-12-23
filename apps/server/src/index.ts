import { alerts, notifyWicket } from "./push";
import { fixtures, scorecard } from "./fixtures";
import { assistant, schedule } from "./assistant";
import { fallback, type Delivery } from "./insights";
import { chat } from "./chat";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import { createServer } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { auth, cache, db, requireUser, log } from "./auth";
import {
  initial,
  deliver,
  randomOutcome,
  type State,
} from "../../../packages/cricket-engine";

import { lockedMatch, predictions, settle } from "./predictions";
import { targetOver } from "../../../packages/cricket-engine";
const app = express();
app.use(helmet(), express.json({ limit: "8kb" }));
app.use("/api/auth", auth);
app.get("/api/health", (_, res) => res.json({ status: "ok" }));
app.get("/api/matches", async (_, res) =>
  res.json({ matches: await db.match.findMany() }),
);
app.get("/api/fixtures", async (_, res) => {
  res.set("Cache-Control", "no-store");
  res.json(await fixtures(cache, process.env.CRICKETDATA_KEY));
});
app.get("/api/fixtures/:id/scorecard", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (process.env.CRICKETDATA_SCORECARDS !== "true")
    return res.json({ state: "summaryOnly" });
  res.json(await scorecard(cache, process.env.CRICKETDATA_KEY, req.params.id));
});
const matchId = "demo";
const base = "/api/matches/demo";
app.use(base + "/alerts", alerts);
app.use(base, predictions, assistant);
app.use(base + "/chat", chat);
app.get(base + "/scorecard", async (_, res) => {
  const m = await db.match.findUniqueOrThrow({ where: { id: matchId } });
  res.json({ ...m, nextOver: targetOver(m.state as State) });
});
function history(seq: number) {
  return db.ball.findMany({
    where: { matchId, seq: { gt: seq } },
    orderBy: { seq: "asc" },
  });
}
function message(row: {
  seq: number;
  data: unknown;
  createdAt: Date;
  commentary: string | null;
  source: string | null;
}) {
  return {
    type: "ball",
    matchId,
    seq: row.seq,
    createdAt: row.createdAt,
    commentary: row.commentary ?? fallback(row.data as Delivery),
    source: row.source ?? "rules",
    ...(row.data as object),
  };
}
app.get(base + "/balls", async (req, res) => {
  const since = Number(req.query.since ?? 0);
  if (!Number.isSafeInteger(since) || since < 0) return res.sendStatus(400);
  res.json({ balls: (await history(since)).map(message) });
});
let running: Promise<void> | undefined;
function tick() {
  running ??= writeDelivery().finally(() => {
    running = undefined;
  });
  return running;
}
async function writeDelivery() {
  const row = await db.$transaction(
    async (tx) => {
      const m = await lockedMatch(tx);
      const last = await tx.ball.findFirst({
        select: { createdAt: true },
        where: { matchId },
        orderBy: { seq: "desc" },
      });
      if (last && Date.now() - last.createdAt.getTime() < 1500) return;
      const { state, data } = deliver(m.state as State, randomOutcome());
      await settle(tx, data);
      const seq = m.seq + 1;
      await tx.match.update({ where: { id: matchId }, data: { seq, state } });
      return tx.ball.create({
        data: {
          matchId,
          seq,
          data,
          commentary: fallback(data),
          source: "rules",
        },
      });
    },
    { maxWait: 5000, timeout: 5000 },
  );
  if (row) {
    await cache.publish("demo:balls", JSON.stringify(message(row)));
    schedule(row.seq, row.data as Delivery);
    void notifyWicket(row.seq, row.data as Delivery).catch(() =>
      log.warn("Wicket alerts unavailable"),
    );
  }
}
app.post(base + "/simulate", requireUser, async (_, res) => {
  if (res.locals.user.role !== "admin") return res.sendStatus(403);
  await tick();
  res.json({ status: "ok" });
});
app.use(express.static("apps/web/dist"));
app.use(((err, req, res, next) => {
  if (res.headersSent) return next(err);
  log.error({ path: req.path, kind: err.name });
  res.sendStatus(err.status === 400 ? 400 : 500);
}) as ErrorRequestHandler);
const server = createServer(app);
const hub = new WebSocketServer({ server, path: "/ws", maxPayload: 1024 });
type Event = { seq: number };
const clients = new Map<
  WebSocket,
  { last: number; replay: boolean; queue: Event[] }
>();
function send(ws: WebSocket, event: Event, replayed = false) {
  const c = clients.get(ws);
  if (!c || event.seq <= c.last) return;
  if (c.replay) {
    c.queue.push(event);
    return;
  }
  if (event.seq !== c.last + 1 || ws.bufferedAmount > 4000000)
    return ws.close(1013, "Reconnect with last seq");
  ws.send(JSON.stringify({ ...event, replayed }));
  c.last = event.seq;
}
hub.on("connection", (ws, req) => {
  const p = new URL(req.url!, "http://localhost").searchParams;
  const last = Number(p.get("since") ?? 0);
  if (p.get("matchId") !== matchId || !Number.isSafeInteger(last) || last < 0)
    return ws.close(1008);
  const c = { last, replay: true, queue: [] as Event[] };
  clients.set(ws, c);
  ws.on("close", () => clients.delete(ws));
  ws.on("error", () => ws.terminate());
  // Register before reading so a delivery committed during replay cannot be lost.
  history(last)
    .then((rows) => {
      c.replay = false;
      for (const row of rows) send(ws, message(row), true);
      for (const item of c.queue) send(ws, item);
      c.queue = [];
    })
    .catch(() => ws.close(1011));
});
await cache.connect();
const sub = cache.duplicate();
sub.on("error", () => log.error("Subscriber unavailable"));
await sub.connect();
await sub.subscribe(["demo:chat", "demo:insights"], (raw) => {
  for (const ws of clients.keys())
    if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 4000000)
      ws.send(raw);
});
await sub.subscribe("demo:balls", (raw) => {
  const event = JSON.parse(raw);
  for (const ws of clients.keys()) send(ws, event);
});
await db.match.upsert({
  where: { id: matchId },
  create: { id: matchId, state: initial() },
  update: {},
});
// Reconstruct new counters when resuming an earlier demo snapshot.
await db.$transaction(async (tx) => {
  const { state } = await lockedMatch(tx);
  const s = state as State;
  if (s.bowlers) return;
  const rows = await tx.ball.findMany({
    where: { matchId },
    orderBy: { seq: "desc" },
  });
  let upgraded = initial(s.cycle, s.innings, s.target);
  for (const row of rows.reverse()) {
    const b = row.data as ReturnType<typeof deliver>["data"];
    if (b.innings !== s.innings || b.cycle !== s.cycle) continue;
    upgraded.freeHit = false;
    upgraded = deliver(upgraded, b.outcome).state;
  }
  await tx.match.update({ where: { id: matchId }, data: { state: upgraded } });
});
setInterval(() => tick().catch((err) => log.error(err)), 2000);
server.listen(Number(process.env.PORT ?? 3000), () =>
  log.info("Match centre ready"),
);
