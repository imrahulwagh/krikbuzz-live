import * as push from "web-push";
import { Router } from "express";
import { z } from "zod";
import { cache, requireUser, log } from "./auth";
import { facts, type Delivery } from "./insights";
const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } =
  process.env;
const prefix = "wicket:demo:";
export const alerts = Router();
alerts.use(requireUser);
alerts.get("/", async (_, res) => {
  const saved = await cache.get(prefix + res.locals.user.id);
  res.json({
    publicKey: publicKey && privateKey ? publicKey : null,
    endpoint: saved ? JSON.parse(saved).endpoint : null,
  });
});
alerts.delete("/", async (_, res) => {
  await cache.del(prefix + res.locals.user.id);
  res.sendStatus(204);
});
alerts.post("/", async (req, res) => {
  if (!publicKey || !privateKey) return res.sendStatus(503);
  const result = subscription.safeParse(req.body);
  if (!result.success) return res.sendStatus(400);
  await cache.set(prefix + res.locals.user.id, JSON.stringify(result.data), {
    EX: 2592000,
  });
  res.sendStatus(204);
});
export const subscription = z.object({
  endpoint: z
    .string()
    .max(2048)
    .regex(
      /^https:\/\/(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)\/[a-zA-Z0-9_~:.%/?=&+-]+$/,
    ),
  keys: z.object({
    p256dh: z.string().regex(/^[\w-]{87}$/),
    auth: z.string().regex(/^[\w-]{22}$/),
  }),
});
export function wicketPayload(seq: number, b: Delivery) {
  if (!b.isWicket) return null;
  const f = facts(b);
  return JSON.stringify({
    seq,
    body:
      f.batter + " out · " + f.team + " " + f.score + " (" + f.overs + " ov)",
  });
}
export async function notifyWicket(seq: number, b: Delivery) {
  const payload = wicketPayload(seq, b);
  if (!payload || !publicKey || !privateKey) return;
  const sent = new Set<string>();
  for await (const keys of cache.scanIterator({
    MATCH: prefix + "*",
    COUNT: 32,
  })) {
    if (!keys.length) continue;
    const entries = await cache.mGet(keys);
    await Promise.all(
      entries.map(async (raw, i) => {
        if (!raw) return;
        const sub = subscription.parse(JSON.parse(raw));
        if (sent.has(sub.endpoint)) return;
        sent.add(sub.endpoint);
        try {
          await sendAlert(sub, payload);
        } catch (e) {
          if (
            e instanceof push.WebPushError &&
            [404, 410].includes(e.statusCode)
          ) {
            await cache.eval(
              "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0",
              { keys: [keys[i]], arguments: [raw] },
            );
          } else log.warn({ seq }, "Wicket notification failed");
        }
      }),
    );
  }
}

async function sendAlert(sub: push.PushSubscription, payload: string) {
  await push.sendNotification(sub, payload, {
    TTL: 30,
    timeout: 5000,
    vapidDetails: {
      publicKey: publicKey!,
      privateKey: privateKey!,
      subject:
        process.env.VAPID_SUBJECT ||
        "https://github.com/imrahulwagh/krikbuzz-live",
    },
  });
}
alerts.post("/test", async (req, res) => {
  if (!publicKey || !privateKey) return res.sendStatus(503);
  const id = res.locals.user.id;
  const saved = await cache.get(prefix + id);
  if (!saved) return res.sendStatus(404);
  const sub = subscription.parse(JSON.parse(saved));
  if (sub.endpoint !== req.body?.endpoint) return res.sendStatus(409);
  if (!(await cache.set("test-wicket:" + id, "1", { NX: true, EX: 15 })))
    return res.sendStatus(429);
  try {
    await sendAlert(
      sub,
      JSON.stringify({
        seq: 0,
        test: true,
        body: "Test alert · Your browser received this message.",
      }),
    );
    res.sendStatus(202);
  } catch (e) {
    const status = e instanceof push.WebPushError ? e.statusCode : 0;
    res.status(502).json({ status });
  }
});
