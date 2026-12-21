import { test, expect } from "vitest";
import { deliver, initial, nextState } from "../packages/cricket-engine";
test("extras do not finish an over", () => {
  let s = initial();
  for (const run of ["1", "2", "0", "0", "4", "Nb", "Wd"])
    s = deliver(s, run).state;
  expect(s.legal).toBe(5);
  const { data } = deliver(s, "6");
  expect([data.overs, data.runRate, data.overRuns, data.striker]).toEqual([
    "1.0",
    15,
    15,
    0,
  ]);
});
test("all out, chase and loop", () => {
  let s = initial();
  for (let i = 0; i < 10; i++) s = deliver(s, "W").state;
  expect(nextState(s).target).toBe(1);
  expect(nextState(deliver(s, "Wd").state)).toEqual(initial(2));
});
import { targetOver, points } from "../packages/cricket-engine";
test("opening wide locks the over, free hit survives a wide", () => {
  let s = initial();
  expect(targetOver(s)?.over).toBe(1);
  for (const o of ["Nb", "Wd", "W", "4"]) s = deliver(s, o).state;
  expect(s.bowlers[0]).toEqual({ runs: 6, balls: 2, wickets: 0 });
  expect([s.extras, s.partnership, targetOver(s)?.over]).toEqual([2, 6, 2]);
});
test("twenty overs rotate five bowlers and open the chase", () => {
  let s = initial();
  for (let i = 0; i < 120; i++) s = deliver(s, "1").state;
  expect(s.bowlers.every((b) => b.balls === 24)).toBe(true);
  expect(targetOver(s)).toEqual({ cycle: 1, innings: 2, over: 1 });
  expect(nextState(s).target).toBe(121);
});
test("bucket boundaries and distance", () => {
  expect([5, 6, 10, 11].map((n) => [0, 1, 2].map((i) => points(i, n)))).toEqual(
    [
      [10, 3, 0],
      [3, 10, 3],
      [3, 10, 3],
      [0, 3, 10],
    ],
  );
});
