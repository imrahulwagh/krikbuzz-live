import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db, cache, requireUser, log } from "./auth";
import { allowed } from "./moderation";
const matchId = "demo";
const select = {
  id: true,
  matchId: true,
  text: true,
  createdAt: true,
  user: { select: { name: true } },
};
export const chat = Router();
chat.get("/", async (_, res) => {
  const rows = await db.chatMessage.findMany({
    where: { matchId },
    orderBy: { id: "desc" },
    take: 50,
    select,
  });
  res.json({ messages: rows.reverse() });
});
// Redis time and one atomic operation keep concurrent tabs on the same window.
const windowScript = `
local t=redis.call('TIME')
local now=t[1]*1000+math.floor(t[2]/1000)
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',now-10000)
if redis.call('ZCARD',KEYS[1])>=5 then return 0 end
redis.call('ZADD',KEYS[1],now,ARGV[1])
redis.call('PEXPIRE',KEYS[1],10000)
return 1`;
chat.post("/", requireUser, async (req, res) => {
  const input = z.string().trim().min(1).max(300).safeParse(req.body?.text);
  if (!input.success)
    return res.status(400).json({ error: "Enter 1–300 characters." });
  const text = input.data,
    userId = res.locals.user.id;
  const ok = await cache.eval(windowScript, {
    keys: ["chat:" + userId],
    arguments: [randomUUID()],
  });
  if (!ok)
    return res
      .status(429)
      .json({ error: "Five messages per 10 seconds. Try again shortly." });
  try {
    if (!(await allowed(text)))
      return res
        .status(422)
        .json({ error: "Please keep the discussion respectful." });
  } catch {
    return res
      .status(503)
      .json({ error: "Moderation unavailable. Message not sent." });
  }
  const message = await db.chatMessage.create({
    data: { matchId, userId, text },
    select,
  });
  await cache
    .publish("demo:chat", JSON.stringify({ type: "chat", message }))
    .catch(() => log.warn("Chat notification failed"));
  res.json({ message });
});
