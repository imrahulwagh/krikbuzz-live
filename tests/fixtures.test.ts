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
  const [live, finished, scheduled] = parseGames({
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
