import { useState, useEffect } from "react";
import { Trophy, Target } from "lucide-react";
import {
  buckets,
  targetOver,
  type State,
} from "../../../packages/cricket-engine";
type Pick = {
  cycle: number;
  innings: number;
  over: number;
  bucket: string;
  points: number | null;
};
type Rank = { userId: string; name: string; points: number };
const base = "/api/matches/demo";
function headers() {
  return {
    Authorization: "Bearer " + sessionStorage.getItem("token"),
    "Content-Type": "application/json",
  };
}
export function FanZone({
  ball,
  name,
  login,
}: {
  ball: State & { complete: boolean; over: number };
  name: string;
  login: () => void;
}) {
  const [picks, set] = useState<Pick[]>([]);
  const [ranks, rank] = useState<Rank[]>([]);
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  const next = targetOver({
    ...ball,
    overRuns: ball.complete ? 0 : ball.overRuns,
  });
  const selected = picks.find(
    (p) =>
      p.cycle === next?.cycle &&
      p.innings === next.innings &&
      p.over === next.over,
  );
  const latest = picks.find((p) => p.points !== null);
  const phase = [
    ball.cycle,
    ball.innings,
    ball.over,
    ball.complete,
    ball.ended,
  ].join("-");
  useEffect(() => {
    let active = true;
    warn("");
    async function refresh() {
      const board = await fetch(base + "/leaderboard");
      if (!board.ok) throw Error();
      const data = await board.json();
      if (active) rank(data.leaderboard);
      if (!name) {
        if (active) set([]);
        return;
      }
      const r = await fetch(base + "/predictions/me", { headers: headers() });
      if (!r.ok) throw Error();
      const mine = await r.json();
      if (active) set(mine.predictions);
    }
    refresh().catch(() => {
      if (active)
        warn("Could not refresh. Check your connection or sign in again.");
    });
    return () => {
      active = false;
    };
  }, [phase, name]);
  async function submit(bucket: string) {
    if (!name) return login();
    wait(true);
    warn("");
    try {
      const r = await fetch(base + "/predictions", {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ ...next, bucket }),
      });
      if (r.status === 401)
        return warn("Session expired. Sign out and back in.");
      const data = await r.json();
      if (!r.ok) return warn(data.error);
      set((old) => [{ ...data.prediction, points: null }, ...old]);
    } catch {
      warn("Connection lost. Check your prediction before retrying.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="fan">
      <section>
        <h3>
          <Target size={20} /> Predict the over
        </h3>
        {next ? (
          <>
            <p>
              Innings {next.innings} · Over {next.over} · Total runs
            </p>
            <div className="choices">
              {buckets.map((x) => (
                <button
                  key={x}
                  aria-pressed={selected?.bucket === x}
                  disabled={busy || !!selected}
                  onClick={() => submit(x)}
                >
                  {x}
                </button>
              ))}
            </div>
            <p role="status">
              {selected
                ? "Prediction saved · " + selected.bucket + " runs"
                : name
                  ? "Exact +10 · Neighbouring bucket +3"
                  : "Choose a bucket to sign in and play"}
            </p>
          </>
        ) : (
          <p>Predictions reopen next match.</p>
        )}
        {name && latest && (
          <p>
            Last result · Over {latest.over} <b>+{latest.points} pts</b>
          </p>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
      <section>
        <h3>
          <Trophy size={20} /> Leaderboard
        </h3>
        {ranks.length ? (
          <ol>
            {ranks.map((r, i) => (
              <li key={r.userId}>
                <time>#{i + 1}</time>
                <b>{r.name}</b>
                <small>{r.points} pts</small>
              </li>
            ))}
          </ol>
        ) : (
          <p>Rankings appear after the first scored prediction.</p>
        )}
      </section>
    </div>
  );
}
