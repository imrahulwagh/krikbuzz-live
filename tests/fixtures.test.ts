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

import { scorecard, parseCard } from "../apps/server/src/fixtures";
const detailed = {
  status: "success",
  data: {
    id: "t1",
    apikey: "private",
    scorecard: [
      {
        inning: "A",
        batting: [
          {
            batsman: { name: "A Sharma" },
            r: 0,
            b: 2,
            "dismissal-text": "not out",
          },
        ],
        bowling: [{ bowler: { name: "B Roy" }, o: 0.2, r: 0, w: 0, eco: 0 }],
        extras: { r: 0 },
      },
    ],
  },
};
test("scorecards require known fixture, retain zeros, strip secrets and reuse cache", async () => {
  const store = storage();
  const request = vi.fn(async () => Response.json(detailed));
  expect((await scorecard(store, "test", "t1", request)).state).toBe("missing");
  await fixtures(store, "test", async () => Response.json(valid));
  const card = await scorecard(store, "test", "t1", request);
  expect(card).toMatchObject({
    state: "ready",
    card: {
      scorecard: [
        {
          batting: [{ batsman: "A Sharma", r: 0 }],
          bowling: [{ bowler: "B Roy", eco: 0 }],
        },
      ],
    },
  });
  expect(JSON.stringify(card)).not.toContain("private");
  expect(await scorecard(store, "test", "t1", request)).toEqual(card);
  expect(request).toHaveBeenCalledTimes(1);
  expect(parseCard(detailed, "different")).toBeNull();
});
test("plan errors produce a cached unavailable state, never fake players", async () => {
  const store = storage();
  await fixtures(store, "test", async () => Response.json(valid));
  const request = vi.fn(async () => Response.json({ status: "failure" }));
  for (let i = 0; i < 2; i++)
    expect(await scorecard(store, "test", "t1", request)).toEqual({
      state: "unavailable",
    });
  expect(request).toHaveBeenCalledTimes(1);
});
test("partial innings preserve verified rows and omit invalid entries", () => {
  expect(
    parseCard(
      {
        status: "success",
        data: {
          id: "t1",
          scorecard: [
            {
              extras: [],
              totals: [],
              batting: [{ batsman: null }, { batsman: "Roy", r: 0 }],
            },
          ],
        },
      },
      "t1",
    )?.scorecard,
  ).toEqual([{ inning: "Innings 1", batting: [{ batsman: "Roy", r: 0 }] }]);
});
test.each([
  [403, "restricted"],
  [429, "quota"],
  [404, "empty"],
  [200, "format"],
] as const)("safe scorecard error %i", async (status, state) => {
  const store = storage();
  await fixtures(store, "test", async () => Response.json(valid));
  expect(
    await scorecard(store, "test", "t1", async () =>
      Response.json(
        { status: "success", reason: "secret", data: { id: "wrong" } },
        { status },
      ),
    ),
  ).toEqual({ state });
});
test("HTTP 200 missing scorecard keeps its reason despite unrelated error fields", async () => {
  const store = storage();
  const writes = vi.spyOn(store, "set");
  await fixtures(store, "test", async () => Response.json(valid));
  const request = vi.fn(async () =>
    Response.json({
      status: "failure",
      reason: "ERR: Scorecard t1 not found",
      message: null,
      data: [],
    }),
  );
  for (let i = 0; i < 2; i++)
    expect(await scorecard(store, "test", "t1", request)).toEqual({
      state: "empty",
    });
  expect(request).toHaveBeenCalledTimes(1);
  expect(writes).toHaveBeenCalledWith(
    expect.stringContaining("card:t1"),
    JSON.stringify({ state: "empty" }),
    { EX: 86400 },
  );
});
