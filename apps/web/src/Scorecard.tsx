import { useState, useRef, useEffect } from "react";
import { X } from "lucide-react";
import type { Card, fixtures } from "../../server/src/fixtures";
type Game = Awaited<ReturnType<typeof fixtures>>["matches"][number];
const messages: Record<string, string> = {
  summaryOnly: "Team scores only. Detailed provider requests are switched off.",
  restricted:
    "CricketData denied scorecard access. Check your key’s permissions.",
  quota:
    "CricketData reports a request limit. Try again after the quota resets.",
  empty:
    "CricketData could not find a scorecard for this match ID. Only team scores are available here.",
  format:
    "The scorecard response could not be verified. Player figures are hidden.",
  network:
    "The scorecard request failed or timed out. Try again in five minutes.",
  limit: "Free request budget reached.",
  missing: "Refresh the match list before trying again.",
  waiting: "Another request is loading this card. Reopen in a few seconds.",
  upcoming: "The innings has not started.",
  disabled: "Score provider is disabled.",
  unavailable: "Player details unavailable. The cause is unconfirmed.",
};
export function Scorecard({
  game,
  close,
  official,
}: {
  game: Game;
  close: () => void;
  official?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, set] = useState<{
    state: string;
    card?: Card;
    fetchedAt?: number;
  }>({ state: "loading" });
  const [index, select] = useState(0);
  useEffect(() => {
    ref.current?.showModal();
    const controller = new AbortController();
    fetch("/api/fixtures/" + encodeURIComponent(game.id) + "/scorecard", {
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((d) => {
        set(d);
        select(Math.max(0, (d.card?.scorecard.length ?? 1) - 1));
      })
      .catch(() => {
        if (!controller.signal.aborted) set({ state: "unavailable" });
      });
    return () => controller.abort();
  }, [game.id]);
  const card = data.card;
  const inn = card?.scorecard[index];
  const total =
    card?.score?.find((s) => s.inning === inn?.inning) ?? card?.score?.[index];
  const ex = inn?.extras;
  const runs = total?.r ?? inn?.totals?.R ?? inn?.totals?.r;
  return (
    <dialog
      className="fullcard"
      ref={ref}
      onClose={close}
      aria-labelledby="score-title"
    >
      <div className="row">
        <h3 id="score-title">{game.teams.join(" vs ")}</h3>
        <button
          aria-label="Close scorecard"
          onClick={() => ref.current?.close()}
        >
          <X />
        </button>
      </div>
      <p>
        {card?.venue} {card?.status || game.status}
      </p>
      {!card &&
        game.scoreText?.map((s, i) => (
          <p className="row" key={i}>
            {s.team}
            <strong>{s.text}</strong>
          </p>
        ))}
      {official && (
        <a href={official} target="_blank" rel="noreferrer">
          Open BCCI match centre ↗
        </a>
      )}
      {data.fetchedAt && (
        <p>
          Saved at{" "}
          {new Date(data.fetchedAt).toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
          })}{" "}
          IST · May be delayed
        </p>
      )}
      {card && inn ? (
        <>
          <div className="prompts">
            {card.scorecard.map((part, i) => (
              <button
                key={i}
                aria-pressed={index === i}
                onClick={() => select(i)}
              >
                {part.inning}
              </button>
            ))}
          </div>
          {runs != null && (
            <h3>
              {runs}/{total?.w ?? inn.totals?.W ?? inn.totals?.w ?? "—"} ·{" "}
              {total?.o ?? inn.totals?.O ?? inn.totals?.o ?? "—"} overs
            </h3>
          )}
          <div className="statwrap" tabIndex={0}>
            <table>
              <caption>Batting</caption>
              <thead>
                <tr>
                  {["Batter", "R", "B", "4s", "6s", "SR"].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {inn.batting?.map((x, i) => (
                  <tr key={i}>
                    <td>
                      <b>{x.batsman}</b>
                      <p>{x["dismissal-text"] || x.dismissal || "—"}</p>
                    </td>
                    {[x.r, x.b, x["4s"], x["6s"], x.sr].map((v, j) => (
                      <td key={j}>{v ?? "—"}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!inn.batting?.length && <p>Batting details pending.</p>}
          {ex && (
            <p>
              Extras {ex.r ?? "—"} · B {ex.b ?? "—"} · LB {ex.lb ?? "—"} · WD{" "}
              {ex.w ?? "—"} · NB {ex.nb ?? "—"} · P {ex.p ?? "—"}
            </p>
          )}
          <div className="statwrap" tabIndex={0}>
            <table>
              <caption>Bowling</caption>
              <thead>
                <tr>
                  {["Bowler", "O", "M", "R", "W", "WD", "NB", "Econ"].map(
                    (x) => (
                      <th key={x}>{x}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {inn.bowling?.map((x, i) => (
                  <tr key={i}>
                    <td>{x.bowler}</td>
                    {[x.o, x.m, x.r, x.w, x.wd, x.nb, x.eco].map((v, j) => (
                      <td key={j}>{v ?? "—"}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!inn.bowling?.length && <p>Bowling details pending.</p>}
        </>
      ) : (
        <p role="status">
          {data.state === "loading"
            ? "Loading scorecard…"
            : messages[data.state] || messages.unavailable}
        </p>
      )}
    </dialog>
  );
}
