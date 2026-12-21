// Run only against a NEW disposable database before starting the app.
import { PrismaClient } from "@prisma/client";
import { initial, deliver } from "../packages/cricket-engine/index.ts";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import WebSocket from "ws";
import assert from "node:assert/strict";
const db = new PrismaClient();
const port = 3128;
const stub = createServer(async (req, res) => {
  let body = "";
  for await (const piece of req) body += piece;
  const { messages } = JSON.parse(body);
  const data = JSON.parse(messages[1].content);
  const output = data.patterns
    ? { pattern: data.patterns[1] }
    : { indices: [0, 3, 5] };
  setTimeout(
    () =>
      res.end(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(output) } }],
        }),
      ),
    data.patterns ? 2800 : 0,
  );
});
let server, ws;
try {
  let state = initial();
  const balls = [];
  for (let seq = 1; seq <= 119; seq++) {
    const d = deliver(state, "1");
    state = d.state;
    balls.push({ seq, data: d.data, createdAt: new Date(Date.now() - 5000) });
  }
  await db.match.create({
    data: { id: "demo", seq: 119, state, balls: { create: balls } },
  });
  stub.listen(0, "127.0.0.1");
  await once(stub, "listening");
  server = spawn(
    process.execPath,
    ["--import", "tsx", "apps/server/src/index.ts"],
    {
      env: {
        ...process.env,
        PORT: String(port),
        AI_URL: "http://127.0.0.1:" + stub.address().port,
        AI_MODEL: "mock",
        AI_KEY: "",
      },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  await once(server.stdout, "data");
  ws = new WebSocket("ws://127.0.0.1:" + port + "/ws?matchId=demo&since=119");
  const events = [];
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Missing summary")), 18000);
    ws.on("error", reject);
    ws.on("message", (raw) => {
      const event = JSON.parse(raw);
      events.push(event);
      if (event.type === "summary") {
        clearTimeout(timer);
        resolve();
      }
    });
  });
  const end = events.find((e) => e.type === "ball" && e.ended);
  const next = events.find((e) => e.type === "ball" && e.seq === end.seq + 1);
  const line = events.find((e) => e.type === "commentary" && e.seq === end.seq);
  assert(
    next && next.innings === 2 && events.indexOf(next) < events.indexOf(line),
  );
  assert.equal(line.source, "model");
  assert(Date.parse(next.createdAt) - Date.parse(end.createdAt) < 3000);
  const { summary } = await (
    await fetch("http://127.0.0.1:" + port + "/api/matches/demo/summary")
  ).json();
  assert.equal(summary.highlights.length, 3);
  assert.equal(summary.source, "model");
  assert.equal(summary.innings, 1);
  console.log(
    "Slow simulated model passed: next innings arrived before final commentary, three highlights persisted.",
  );
} finally {
  ws?.terminate();
  server?.kill();
  stub.close();
  await db.$disconnect();
}
