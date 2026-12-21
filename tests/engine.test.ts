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
