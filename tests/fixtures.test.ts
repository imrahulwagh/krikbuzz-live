import { test, expect, vi } from "vitest";
import { fixtures, parseGames } from "../apps/server/src/fixtures";
const game = {
  id: "t1",
  teams: ["A", "B"],
  status: "Playing",
  matchStarted: true,
  matchEnded: false,
  score: [{ inning: "A Inning 1", r: 75, w: 2, o: 8.4 }],
  dateTimeGMT: "2026-12-22T13:30:00",
};
const valid = { status: "success", data: [game] };
function storage(quota = 1) {
  const entries = new Map<string, string>();
  return {
    get: async (k: string) => entries.get(k),
    set: async (k: string, v: string, o: { NX?: boolean }) => {
      if (o.NX && entries.has(k)) return null;
      entries.set(k, v);
      return "OK";
    },
    eval: async () => quota,
  } as unknown as Parameters<typeof fixtures>[0];
}
test("preserves real over notation, phase and UTC start; strips unknown fields", () => {
  const [live, scheduled, finished] = parseGames({
    status: "success",
    data: [
      { ...game, apikey: "secret" },
      { ...game, matchEnded: true },
      { ...game, matchStarted: false, score: null },
    ],
  });
  expect(live.score[0].o).toBe(8.4);
  expect(live.time).toBe(Date.UTC(2026, 11, 22, 13, 30));
  expect([live.phase, finished.phase, scheduled.phase]).toEqual([
    "In play",
    "Finished",
    "Upcoming",
  ]);
  expect(live).not.toHaveProperty("apikey");
});
test("no key or exhausted budget makes no provider call", async () => {
  const request = vi.fn();
  expect((await fixtures(storage(), undefined, request)).state).toBe(
    "disabled",
  );
  expect((await fixtures(storage(0), "x", request)).state).toBe("limit");
  expect(request).not.toHaveBeenCalled();
});
test("50 simultaneous fans share a single fetch", async () => {
  const request = vi.fn(async () => Response.json(valid));
  const store = storage();
  await Promise.all(
    Array.from({ length: 50 }, () => fixtures(store, "private", request)),
  );
  const hit = await fixtures(store, "private", request);
  expect(hit.state).toBe("ready");
  expect(request).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(hit)).not.toContain("private");
});
test("invalid responses expose no provider errors or made-up scores", async () => {
  for (const body of [
    { status: "failure", reason: "invalid secret" },
    { status: "success", data: [{}] },
  ]) {
    const r = await fixtures(storage(), "x", async () => Response.json(body));
    expect(r).toEqual({ matches: [], fetchedAt: null, state: "unavailable" });
  }
});
test("cricScore surfaces a live match beyond 25 results and strips team abbreviations", async () => {
  const first = Array.from({ length: 25 }, (_, i) => ({
    ...game,
    id: String(i),
    matchEnded: true,
  }));
  const live = {
    id: "live",
    dateTimeGMT: "2026-12-22T13:30:00Z",
    ms: "live",
    t1: "India [IND]",
    t2: "Sri Lanka [SL]",
    t1s: "84/2 (9.1)",
    t2s: null,
  };
  const request = vi.fn(async (input: Parameters<typeof fetch>[0]) => {
    const url = new URL(String(input));
    expect(url.pathname).toBe("/v1/cricScore");
    expect(url.searchParams.has("offset")).toBe(false);
    return Response.json({
      status: "success",
      data: [...first, live, { ...live, id: "later", ms: "fixture", t1s: "" }],
    });
  });
  const result = await fixtures(storage(), "test", request);
  expect(result.matches.length).toBe(27);
  expect(result.matches[0]).toMatchObject({
    teams: ["India", "Sri Lanka"],
    phase: "In play",
    scoreText: [{ team: "India", text: "84/2 (9.1)" }],
  });
  expect(result.matches[1].phase).toBe("Upcoming");
});
