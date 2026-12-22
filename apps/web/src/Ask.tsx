import { Voice } from "./Voice";
import { useState, type FormEvent } from "react";
import { Sparkles, ArrowUpRight } from "lucide-react";
import type { summary } from "../../server/src/insights";
export type Report = Awaited<ReturnType<typeof summary>>;
export function Ask({
  name,
  login,
  report,
}: {
  name: string;
  login: () => void;
  report: Report | null;
}) {
  const [question, set] = useState("");
  const [result, show] = useState("");
  const [busy, wait] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name) return login();
    if (!question.trim() || busy) return;
    wait(true);
    show("");
    try {
      const r = await fetch("/api/matches/demo/ask", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + sessionStorage.getItem("token"),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ question }),
      });
      if (r.status === 401) return show("Session expired. Sign in again.");
      const data = await r.json();
      show(
        r.ok
          ? data.answer +
              (data.innings
                ? " · Match " +
                  data.cycle +
                  " · Innings " +
                  data.innings +
                  " · Delivery #" +
                  data.seq
                : "")
          : data.error,
      );
    } catch {
      show("Could not reach the match. Try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="ask">
      <h3>
        <Sparkles size={20} /> Ask the match
      </h3>
      <p>Current innings · Answers from recorded deliveries</p>
      <div className="prompts">
        {[
          "Who is the top scorer?",
          "How many sixes?",
          "Last over runs?",
          "Current run rate?",
        ].map((q) => (
          <button key={q} onClick={() => set(q)}>
            {q}
          </button>
        ))}
      </div>
      <div className="prompts">
        <Voice fill={set} />
      </div>
      <form onSubmit={submit}>
        <input
          aria-label="Match question"
          placeholder="Ask about this innings…"
          value={question}
          maxLength={200}
          onChange={(e) => set(e.target.value)}
        />
        <button disabled={busy || !question.trim()}>
          {busy ? "…" : "Ask"}
          <ArrowUpRight size={16} />
        </button>
      </form>
      <div role="status">{result}</div>
      {report && (
        <details>
          <summary>
            Latest innings · Match {report.cycle} / Innings {report.innings}
          </summary>
          <b>{report.headline}</b>
          <ul>
            {report.highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
