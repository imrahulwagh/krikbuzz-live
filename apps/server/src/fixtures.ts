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
const compact = z.object({
  id: z.string().min(1),
  t1: z.string().trim().min(1),
  t2: z.string().trim().min(1),
  t1s: z.string().nullish(),
  t2s: z.string().nullish(),
  matchType: z.string().nullish(),
  venue: z.string().nullish(),
  status: z.string().nullish(),
  dateTimeGMT: z.string(),
  ms: z.string().trim().toLowerCase(),
});
function start(value: string) {
  return Date.parse(/(Z|[+-]\d\d:\d\d)$/i.test(value) ? value : value + "Z");
}
function normalize(item: unknown) {
  const parsed = compact.safeParse(item);
  if (parsed.success) {
    const g = parsed.data;
    const teams = [g.t1, g.t2].map((name) =>
      name.replace(/\s*\[[^\]]+\]$/, "").trim(),
    );
    const phase =
      g.ms === "live"
        ? "In play"
        : g.ms === "result"
          ? "Finished"
          : ["fixture", "upcoming", "schedule", "scheduled"].includes(g.ms)
            ? "Upcoming"
            : "Other";
    const scoreText = [g.t1s, g.t2s].flatMap((value, i) =>
      value?.trim() ? [{ team: teams[i], text: value.trim() }] : [],
    );
    return {
      id: g.id,
      teams,
      phase,
      scoreText,
      status: g.status ?? "",
      format: g.matchType?.toUpperCase(),
      venue: g.venue,
      time: start(g.dateTimeGMT),
      score: [],
    };
  }
  const legacy = game.safeParse(item);
  if (!legacy.success) return null;
  const g = legacy.data;
  return {
    id: g.id,
    teams: g.teams,
    status: g.status,
    venue: g.venue,
    format: g.matchType?.toUpperCase(),
    time: start(g.dateTimeGMT),
    phase: g.matchEnded ? "Finished" : g.matchStarted ? "In play" : "Upcoming",
    score: g.score ?? [],
    scoreText: [],
  };
}
function rank(phase: string) {
  return phase === "In play"
    ? 0
    : phase === "Upcoming"
      ? 1
      : phase === "Finished"
        ? 2
        : 3;
}
export function parseGames(raw: unknown) {
  const payload = z
    .object({ status: z.literal("success"), data: z.array(z.unknown()) })
    .parse(raw);
  const matches = payload.data
    .flatMap((item) => {
      const match = normalize(item);
      return match && Number.isFinite(match.time) ? [match] : [];
    })
    .sort(
      (a, b) =>
        rank(a.phase) - rank(b.phase) ||
        (a.phase === "Upcoming" ? a.time - b.time : b.time - a.time),
    );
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
  const saved = await store.get(prefix + "cricScore");
  const previous: Snapshot | null = saved ? JSON.parse(saved) : null;
  const now = Date.now();
  const active = previous?.matches.some(
    (m) => m.phase === "In play" || Math.abs(now - m.time) < 1800000,
  );
  if (previous && now - previous.fetchedAt < (active ? 180000 : 960000))
    return { ...previous, state: "ready" };
  const stale = previous ?? empty;
  const locked = await store.set(prefix + "cricScoreRefresh", "1", {
    NX: true,
    EX: 30,
  });
  if (!locked) return { ...stale, state: "waiting" };
  if (
    !(await store.eval(reserve, {
      keys: [prefix + "quota"],
      arguments: [String(now), randomUUID()],
    }))
  )
    return { ...stale, state: "limit" };
  try {
    const url = new URL("https://api.cricapi.com/v1/cricScore");
    url.searchParams.set("apikey", key.trim());

    const r = await request(url, {
      signal: AbortSignal.timeout(6000),
      redirect: "error",
    });
    if (!r.ok) throw Error("Provider unavailable");
    const snapshot = {
      matches: parseGames(await r.json()),
      fetchedAt: Date.now(),
    };
    await store.set(prefix + "cricScore", JSON.stringify(snapshot), {
      EX: 86400,
    });
    return { ...snapshot, state: "ready" };
  } catch {
    return { ...stale, state: "unavailable" };
  }
}
