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
    extras: 0,
    partnership: 0,
    freeHit: false,
    bowlers: Array.from({ length: 5 }, () => ({
      balls: 0,
      runs: 0,
      wickets: 0,
    })),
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
  if (!/^(0|1|2|3|4|6|Wd|Nb|W)$/.test(outcome)) throw Error("Invalid outcome");
  if (s.freeHit && outcome === "W") outcome = "0";
  const isLegal = !["Wd", "Nb"].includes(outcome);
  const isWicket = outcome === "W";
  const runs = isLegal ? (isWicket ? 0 : Number(outcome)) : 1;
  const over = Math.floor(s.legal / 6) + 1;
  const bowler = (over - 1) % 5;
  const spell = s.bowlers[bowler];
  spell.runs += runs;
  if (isLegal) spell.balls++;
  if (isWicket) spell.wickets++;
  if (!isLegal) s.extras += runs;
  s.freeHit = outcome === "Nb" || (!isLegal && s.freeHit);
  s.partnership = isWicket ? 0 : s.partnership + runs;
  const batter = s.striker;
  s.totalRuns += runs;
  s.overRuns += runs;
  if (isLegal) {
    s.legal++;
    s.batters[batter].balls++;
    s.batters[batter].runs += runs;
    if (isWicket && ++s.wickets < 10) s.striker = s.wickets + 1;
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
      bowler,
      requiredRate:
        s.target && !s.ended
          ? +(((s.target - s.totalRuns) * 6) / (120 - s.legal)).toFixed(2)
          : null,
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

export const buckets = ["0-5", "6-10", "11+"] as const;
export function points(index: number, runs: number) {
  const actual = runs <= 5 ? 0 : runs <= 10 ? 1 : 2;
  return [10, 3, 0][Math.abs(index - actual)];
}
export function targetOver(previous: State) {
  const s = nextState(previous);
  // An opening extra starts the over even when the legal count is unchanged.
  const over = Math.floor(s.legal / 6) + (s.legal % 6 || s.overRuns ? 2 : 1);
  if (over > 20)
    return s.innings === 1 ? { cycle: s.cycle, innings: 2, over: 1 } : null;
  return { cycle: s.cycle, innings: s.innings, over };
}
