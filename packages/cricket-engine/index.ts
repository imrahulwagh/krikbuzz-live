export function initial(cycle = 1, innings = 1, target = 0) {
  return {
    cycle,
    innings,
    target,
    totalRuns: 0,
    wickets: 0,
    legal: 0,
    striker: 0,
    partner: 1,
    overRuns: 0,
    ended: false,
    batters: Array.from({ length: 11 }, () => ({ runs: 0, balls: 0 })),
  };
}
export type State = ReturnType<typeof initial>;
export function nextState(s: State) {
  if (!s.ended) return s;
  return s.innings === 1
    ? initial(s.cycle, 2, s.totalRuns + 1)
    : initial(s.cycle + 1);
}
export function deliver(previous: State, outcome: string) {
  const s = structuredClone(nextState(previous));
  const isLegal = !["Wd", "Nb"].includes(outcome);
  const isWicket = outcome === "W";
  const runs = isLegal ? (isWicket ? 0 : Number(outcome)) : 1;
  const over = Math.floor(s.legal / 6) + 1;
  const batter = s.striker;
  s.totalRuns += runs;
  s.overRuns += runs;
  if (isLegal) {
    s.legal++;
    s.batters[batter].balls++;
    s.batters[batter].runs += runs;
    if (isWicket) s.striker = ++s.wickets + 1;
    if (runs % 2) [s.striker, s.partner] = [s.partner, s.striker];
  }
  const complete = isLegal && s.legal % 6 === 0;
  const overRuns = s.overRuns;
  if (complete) {
    s.overRuns = 0;
    [s.striker, s.partner] = [s.partner, s.striker];
  }
  s.ended =
    s.wickets === 10 ||
    s.legal === 120 ||
    (s.target > 0 && s.totalRuns >= s.target);
  return {
    state: s,
    data: {
      ...s,
      over,
      overRuns,
      complete,
      outcome,
      batter,
      runs,
      isWicket,
      isLegal,
      overs: Math.floor(s.legal / 6) + "." + (s.legal % 6),
      runRate: s.legal ? +((6 * s.totalRuns) / s.legal).toFixed(2) : 0,
    },
  };
}
export function randomOutcome() {
  const choices = "0 0 0 0 0 1 1 1 1 1 1 1 2 2 3 4 4 6 W Wd Nb".split(" ");
  return choices[Math.floor(Math.random() * choices.length)];
}
