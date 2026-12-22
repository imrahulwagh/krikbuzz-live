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
local cost=tonumber(ARGV[3] or '1')
if redis.call('ZCARD',KEYS[1])+cost>90 then return 0 end
for i=1,cost do redis.call('ZADD',KEYS[1],now,ARGV[2]..':'..i) end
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

const value = z.union([z.number(), z.string()]).nullish();
const person = z
  .union([z.string(), z.object({ name: z.string() })])
  .transform((v) => (typeof v === "string" ? v : v.name));
const detailed = z.object({
  id: z.string(),
  venue: z.string().nullish(),
  status: z.string().nullish(),
  score: z.array(inning).nullish().catch(undefined),
  scorecard: z
    .array(
      z.object({
        inning: z.string().trim().min(1).catch(""),
        totals: z
          .object({
            R: value,
            W: value,
            O: value,
            r: value,
            w: value,
            o: value,
          })
          .nullish()
          .catch(undefined),
        extras: z
          .object({
            r: value,
            b: value,
            lb: value,
            w: value,
            nb: value,
            p: value,
          })
          .nullish()
          .catch(undefined),
        batting: z
          .array(
            z
              .object({
                batsman: person,
                "dismissal-text": z.string().nullish(),
                dismissal: z.string().nullish(),
                r: value,
                b: value,
                "4s": value,
                "6s": value,
                sr: value,
              })
              .nullable()
              .catch(null),
          )
          .transform((rows) => rows.filter((row) => row !== null))
          .nullish(),
        bowling: z
          .array(
            z
              .object({
                bowler: person,
                o: value,
                m: value,
                r: value,
                w: value,
                eco: value,
                wd: value,
                nb: value,
              })
              .nullable()
              .catch(null),
          )
          .transform((rows) => rows.filter((row) => row !== null))
          .nullish(),
      }),
    )
    .min(1),
});
export type Card = z.output<typeof detailed>;
export function parseCard(raw: unknown, id: string) {
  const response = z
    .object({ status: z.literal("success"), data: detailed })
    .safeParse(raw);
  if (!response.success || response.data.data.id !== id) return null;
  const card = response.data.data;
  card.scorecard.forEach((part, i) => {
    part.inning ||= card.score?.[i]?.inning || "Innings " + (i + 1);
  });
  return card.scorecard.some((x) => x.batting?.length || x.bowling?.length)
    ? card
    : null;
}
function failureState(status: number, body: unknown) {
  const parsed = z
    .object({
      status: z.string().optional().catch(undefined),
      reason: z.string().optional().catch(undefined),
      message: z.string().optional().catch(undefined),
      data: z
        .object({ scorecard: z.array(z.unknown()).nullish() })
        .nullish()
        .catch(undefined),
    })
    .safeParse(body);
  const info = parsed.success ? parsed.data : undefined;
  const reason = [info?.reason, info?.message].join(" ");
  if (
    status === 429 ||
    /quota|exhaust|rate limit|hits? (?:limit|exceeded)|credits? (?:used|over|exhausted)/i.test(
      reason,
    )
  )
    return "quota";
  if (
    status === 401 ||
    status === 403 ||
    status === 402 ||
    /subscription|upgrade|not (?:authorized|allowed)|invalid api|premium|paid plan/i.test(
      reason,
    )
  )
    return "restricted";
  if (status === 404 || /no data|not found|not available yet/i.test(reason))
    return "empty";
  if (info?.status === "success")
    return info.data?.scorecard?.length === 0 || info.data === null
      ? "empty"
      : "format";
  return "unavailable";
}
export async function scorecard(
  store: Store,
  key: string | undefined,
  id: string,
  request = fetch,
) {
  if (!key?.trim()) return { state: "disabled" };
  if (!/^[a-z0-9-]{1,80}$/i.test(id)) return { state: "missing" };
  const list = await store.get(prefix + "cricScore");
  const match =
    list && (JSON.parse(list) as Snapshot).matches.find((m) => m.id === id);
  if (!match) return { state: "missing" };
  if (match.phase === "Upcoming") return { state: "upcoming" };
  const name = prefix + "card:" + id;
  const saved = await store.get(name);
  if (saved)
    return JSON.parse(saved) as {
      state: string;
      card?: Card;
      fetchedAt?: number;
    };
  if (!(await store.set(name + ":lock", "1", { NX: true, EX: 15 })))
    return { state: "waiting" };
  // Reserve ten credits even if the provider fails. Keep the fixture budget shared.
  if (
    !(await store.eval(reserve, {
      keys: [prefix + "quota"],
      arguments: [String(Date.now()), randomUUID(), "10"],
    }))
  )
    return { state: "limit" };
  let state = "network";
  try {
    const url = new URL("https://api.cricapi.com/v1/match_scorecard");
    url.searchParams.set("apikey", key.trim());
    url.searchParams.set("offset", "0");
    url.searchParams.set("id", id);
    const r = await request(url, {
      signal: AbortSignal.timeout(7000),
      redirect: "error",
    });
    const body: unknown = await r.json().catch(() => null);
    const card = r.ok ? parseCard(body, id) : null;
    if (!card) {
      state = failureState(r.status, body);
      throw Error();
    }
    const snapshot = { state: "ready", card, fetchedAt: Date.now() };
    await store.set(name, JSON.stringify(snapshot), {
      EX: match.phase === "Finished" ? 86400 : 600,
    });
    return snapshot;
  } catch {
    await store.set(name, JSON.stringify({ state }), {
      EX: state === "empty" ? 86400 : 300,
    });
    return { state };
  }
}
