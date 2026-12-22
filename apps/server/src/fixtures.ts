import { z } from "zod";
import { randomUUID } from "node:crypto";
import type { cache } from "./auth";

const inning = z.object({
  inning: z.string().min(1),
  r: z.number().int().nonnegative(),
  w: z.number().int().min(0).max(10),
  o: z.number().nonnegative(),
});
const game = z.object({
  id: z.string().min(1),
  teams: z.array(z.string().min(1)).length(2),
  status: z.string(),
  venue: z.string().nullish(),
  matchType: z.string().nullish(),
  dateTimeGMT: z.string(),
  matchStarted: z.boolean(),
  matchEnded: z.boolean(),
  score: z.array(inning).nullish(),
});
export function parseGames(raw: unknown) {
  const payload = z
    .object({ status: z.literal("success"), data: z.array(z.unknown()) })
    .parse(raw);
  const matches = payload.data.flatMap((item) => {
    const parsed = game.safeParse(item);
    if (!parsed.success) return [];
    const g = parsed.data;
    const time = Date.parse(g.dateTimeGMT.replace(/Z?$/i, "Z"));
    if (!Number.isFinite(time)) return [];
    return [
      {
        id: g.id,
        teams: g.teams,
        status: g.status,
        venue: g.venue,
        format: g.matchType?.toUpperCase(),
        time,
        phase: g.matchEnded
          ? "Finished"
          : g.matchStarted
            ? "In play"
            : "Upcoming",
        score: g.score ?? [],
      },
    ];
  });
  if (payload.data.length && !matches.length)
    throw Error("No valid provider fixtures");
  return matches;
}
type Snapshot = { matches: ReturnType<typeof parseGames>; fetchedAt: number };
type Store = Pick<typeof cache, "get" | "set" | "eval">;
const prefix = "cricketdata:v1:";
// One requester refreshes all tabs and instances. Count failed requests too.
const reserve = `
local now=tonumber(ARGV[1])
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',now-86400000)
if redis.call('ZCARD',KEYS[1])>=90 then return 0 end
redis.call('ZADD',KEYS[1],now,ARGV[2])
redis.call('EXPIRE',KEYS[1],86401)
return 1`;
export async function fixtures(
  store: Store,
  key: string | undefined,
  request = fetch,
) {
  const empty = { matches: [], fetchedAt: null };
  if (!key?.trim()) return { ...empty, state: "disabled" };
  const saved = await store.get(prefix + "scores");
  const previous: Snapshot | null = saved ? JSON.parse(saved) : null;
  const now = Date.now();
  const active = previous?.matches.some(
    (m) => m.phase === "In play" || Math.abs(now - m.time) < 1800000,
  );
  if (previous && now - previous.fetchedAt < (active ? 180000 : 960000))
    return { ...previous, state: "ready" };
  const stale = previous ?? empty;
  const locked = await store.set(prefix + "refresh", "1", { NX: true, EX: 30 });
  if (!locked) return { ...stale, state: "waiting" };
  if (
    !(await store.eval(reserve, {
      keys: [prefix + "quota"],
      arguments: [String(now), randomUUID()],
    }))
  )
    return { ...stale, state: "limit" };
  try {
    const url = new URL("https://api.cricapi.com/v1/currentMatches");
    url.searchParams.set("apikey", key.trim());
    url.searchParams.set("offset", "0");
    const r = await request(url, {
      signal: AbortSignal.timeout(6000),
      redirect: "error",
    });
    if (!r.ok) throw Error("Provider unavailable");
    const snapshot = {
      matches: parseGames(await r.json()),
      fetchedAt: Date.now(),
    };
    await store.set(prefix + "scores", JSON.stringify(snapshot), { EX: 86400 });
    return { ...snapshot, state: "ready" };
  } catch {
    return { ...stale, state: "unavailable" };
  }
}
