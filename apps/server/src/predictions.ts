import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db, requireUser } from "./auth";
import {
  targetOver,
  buckets,
  points,
  type State,
  type deliver,
} from "../../../packages/cricket-engine";
const matchId = "demo";
export const predictions = Router();
const input = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(20),
  bucket: z.enum(buckets),
  cycle: z.number().int().positive().optional(),
});
export async function lockedMatch(tx: Prisma.TransactionClient) {
  await tx.$queryRaw`SELECT id FROM "Match" WHERE id='demo' FOR UPDATE`;
  return tx.match.findUniqueOrThrow({ where: { id: matchId } });
}
predictions.post("/predictions", requireUser, async (req, res) => {
  const body = input.safeParse(req.body);
  if (!body.success)
    return res.status(400).json({ error: "Invalid prediction" });
  const { cycle, innings, over, bucket } = body.data;
  const userId = res.locals.user.id;
  const result = await db.$transaction(async (tx) => {
    const m = await lockedMatch(tx);
    const target = targetOver(m.state as State);
    if (
      !target ||
      target.innings !== innings ||
      target.over !== over ||
      (cycle !== undefined && cycle !== target.cycle)
    )
      return { error: "Prediction window closed" };
    const data = { matchId, userId, ...target, bucket };
    const inserted = await tx.prediction.createMany({
      data: [data],
      skipDuplicates: true,
    });
    return inserted.count
      ? { prediction: data }
      : { error: "Already predicted" };
  });
  res.status("error" in result ? 409 : 200).json(result);
});
predictions.get("/predictions/me", requireUser, async (_, res) => {
  const history = await db.prediction.findMany({
    where: { matchId, userId: res.locals.user.id },
    orderBy: [{ cycle: "desc" }, { innings: "desc" }, { over: "desc" }],
    take: 20,
  });
  res.json({ predictions: history });
});
predictions.get("/leaderboard", async (_, res) => {
  const leaderboard =
    await db.$queryRaw`SELECT u.id AS "userId", u.name, SUM(p.points)::int AS points
 FROM "Prediction" p JOIN "User" u ON p."userId"=u.id
 WHERE p."matchId"=${matchId} AND p.points IS NOT NULL
 GROUP BY u.id ORDER BY points DESC,u.id LIMIT 100`;
  res.json({ leaderboard });
});
export async function settle(
  tx: Prisma.TransactionClient,
  b: ReturnType<typeof deliver>["data"],
) {
  if (!b.complete && !b.ended) return;
  const { cycle, innings, over, overRuns } = b;
  for (const [i, bucket] of buckets.entries()) {
    await tx.prediction.updateMany({
      where: { matchId, cycle, innings, over, bucket, points: null },
      data: { points: points(i, overRuns) },
    });
  }
}
