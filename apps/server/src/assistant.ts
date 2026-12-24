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
async function update(
  seq: number,
  b: Delivery,
  kind: "commentary" | "summary",
) {
  const where = { matchId_seq: { matchId, seq } };
  let stage = "generate";
  try {
    const data =
      kind === "commentary"
        ? await commentary(b)
        : { summary: await summary(await innings(seq)) };
    stage = "persist";
    await db.ball.update({ where, data });
    stage = "publish";
    await cache.publish(
      "demo:insights",
      JSON.stringify({ type: kind, seq, ...data }),
    );
  } catch (error) {
    const code =
      error instanceof Prisma.PrismaClientKnownRequestError
        ? error.code
        : undefined;
    log.warn({ seq, kind, stage, code }, "Insight update unavailable");
  }
}
export function schedule(seq: number, b: Delivery) {
  void update(seq, b, "commentary").then(() => {
    if (b.ended) return update(seq, b, "summary");
  });
}
