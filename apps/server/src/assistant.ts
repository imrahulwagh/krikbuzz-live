import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { cache, db, log, requireUser } from "./auth";
import { answer, commentary, summary, type Delivery } from "./insights";
const matchId = "demo";
export const assistant = Router();
// Freeze the end sequence before reading. Stop at the previous innings boundary.
async function innings(seq: number) {
  const rows: Delivery[] = [];
  while (seq > 0) {
    const batch = await db.ball.findMany({
      where: { matchId, seq: { lte: seq } },
      orderBy: { seq: "desc" },
      select: { seq: true, data: true },
      take: 150,
    });
    if (!batch.length) break;
    for (const item of batch) {
      const d = item.data as Delivery;
      if (
        rows.length &&
        (rows[0].innings !== d.innings || rows[0].cycle !== d.cycle)
      )
        return rows.reverse();
      rows.push(d);
      seq = item.seq - 1;
    }
  }
  return rows.reverse();
}
assistant.post("/ask", requireUser, async (req, res) => {
  const question = z
    .string()
    .trim()
    .min(1)
    .max(200)
    .safeParse(req.body?.question);
  if (!question.success)
    return res
      .status(400)
      .json({ error: "Enter a question of up to 200 characters." });
  const key = "ask:" + res.locals.user.id;
  const hits = await cache.incr(key);
  if (hits === 1) await cache.expire(key, 60);
  if (hits > 20)
    return res
      .status(429)
      .json({ error: "Please wait a minute before asking again." });
  const { seq } = await db.match.findUniqueOrThrow({ where: { id: matchId } });
  const rows = await innings(seq);
  res.json({
    ...(await answer(question.data, rows)),
    seq,
    innings: rows.at(-1)?.innings,
    cycle: rows.at(-1)?.cycle,
  });
});
assistant.get("/summary", async (_, res) => {
  const latest = await db.ball.findFirst({
    where: { matchId, summary: { not: Prisma.DbNull } },
    orderBy: { seq: "desc" },
    select: { summary: true },
  });
  res.json({ summary: latest?.summary ?? null });
});
async function update(seq: number, b: Delivery) {
  const where = { matchId_seq: { matchId, seq } };
  const line = await commentary(b);
  await db.ball.update({ where, data: line });
  await cache.publish(
    "demo:insights",
    JSON.stringify({ type: "commentary", seq, ...line }),
  );
  if (b.ended) {
    const report = await summary(await innings(seq));
    await db.ball.update({ where, data: { summary: report } });
    await cache.publish(
      "demo:insights",
      JSON.stringify({ type: "summary", seq, summary: report }),
    );
  }
}
export function schedule(seq: number, b: Delivery) {
  void update(seq, b).catch(() =>
    log.warn({ seq }, "Insight update unavailable"),
  );
}
