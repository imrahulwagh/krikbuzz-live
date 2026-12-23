import { Alerts } from "./Alerts";
import { useState, useEffect, useRef, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { Crest, Dock, Trend } from "./Dashboard";
import { Sun, Moon, Radio, Activity, X, ArrowUpRight } from "lucide-react";
import type { deliver } from "../../../packages/cricket-engine";
import "./style.css";
import { Ask, type Report } from "./Ask";
type Ball = { commentary: string; source: string } & ReturnType<
  typeof deliver
>["data"] & { seq: number; type: string };
import { players, teams } from "../../../packages/cricket-engine/teams";
import { FanZone } from "./FanZone";
import { Chat, merge, type Message } from "./Chat";
import { Fixtures } from "./Fixtures";
if (
  "serviceWorker" in navigator &&
  document.querySelector('script[src^="/assets/"]')
)
  navigator.serviceWorker
    .register(
      "/sw.js?v=" + encodeURIComponent(import.meta.url.split("/").pop()!),
    )
    .catch(() => {});
const snapshot = "krik-demo-v1";
function restore(): { balls: Ball[]; time: number } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(snapshot) || "null");
    if (saved?.balls?.[0]?.type === "ball" && Number.isInteger(saved.time))
      return saved;
  } catch {
    /* Storage can be disabled */
  }
  return null;
}
function App() {
  const [light, toggle] = useState(() => {
    try {
      return localStorage.getItem("theme") === "light";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = light ? "light" : "dark";
    try {
      localStorage.setItem("theme", document.documentElement.dataset.theme);
    } catch {
      /* session only */
    }
  }, [light]);
  const [real, setReal] = useState(location.hash === "#matches");
  useEffect(() => {
    const sync = () => setReal(location.hash === "#matches");
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const [report, reportSet] = useState<Report | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [historyError, setHistoryError] = useState("Loading chat…");
  function receive(m: Message) {
    setMessages((old) => merge(old, [m]));
  }
  const [saved] = useState(restore);
  const [balls, setBalls] = useState<Ball[]>(saved?.balls ?? []);
  const [stamp, stampSet] = useState(saved?.time);
  useEffect(() => {
    if (!balls.length || balls === saved?.balls) return;
    const time = Date.now();
    stampSet(time);
    try {
      localStorage.setItem(snapshot, JSON.stringify({ balls, time }));
    } catch {
      /* Live updates continue without storage */
    }
  }, [balls, saved]);
  const [status, setStatus] = useState("Connecting");
  const [name, setName] = useState("");
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const token = sessionStorage.getItem("token");
    if (token)
      fetch("/api/auth/me", { headers: { Authorization: "Bearer " + token } })
        .then((r) => r.json())
        .then((data) => {
          if (sessionStorage.getItem("token") === token)
            setName(data.user.name);
        })
        .catch(() => {});
    let last = 0,
      ws: WebSocket,
      delay = 500;
    async function connect() {
      try {
        if (!last) {
          const r = await fetch("/api/matches");
          if (!r.ok) throw Error();
          last = Math.max(0, (await r.json()).matches[0].seq - 36);
        }
        ws = new WebSocket(
          location.origin.replace("http", "ws") +
            "/ws?matchId=demo&since=" +
            last,
        );
        ws.onopen = () => {
          setStatus("Syncing");
          fetch("/api/matches/demo/summary")
            .then((r) => r.json())
            .then((d) => {
              if (d.summary) reportSet(d.summary);
            })
            .catch(() => {});
          fetch("/api/matches/demo/chat")
            .then((r) => {
              if (!r.ok) throw Error();
              return r.json();
            })
            .then(({ messages }) => {
              setMessages((old) => merge(old, messages));
              setHistoryError("");
            })
            .catch(() => setHistoryError("Chat history unavailable."));
          delay = 500;
        };
        ws.onmessage = (e) => {
          const b = JSON.parse(e.data);
          if (b.type === "summary") return reportSet(b.summary);
          if (b.type === "commentary")
            return setBalls((old) =>
              old.map((x) =>
                x.seq === b.seq
                  ? { ...x, commentary: b.commentary, source: b.source }
                  : x,
              ),
            );
          if (b.type === "chat") return receive(b.message);
          if (b.type !== "ball" || b.seq <= last) return;
          if (b.seq !== last + 1) return ws.close();
          last = b.seq;
          if (b.isWicket && b.replayed === false)
            window.dispatchEvent(
              new CustomEvent("demo-wicket", {
                detail: {
                  seq: b.seq,
                  body:
                    teams[b.innings - 1] +
                    " " +
                    b.totalRuns +
                    "/" +
                    b.wickets +
                    " (" +
                    b.overs +
                    " ov)",
                },
              }),
            );
          setStatus("Live");
          setBalls((old) =>
            [b, ...(old === saved?.balls ? [] : old)].slice(0, 36),
          );
        };
        ws.onclose = retry;
      } catch {
        retry();
      }
    }
    function retry() {
      setStatus("Reconnecting");
      setTimeout(connect, delay);
      delay = Math.min(8000, delay * 2);
    }
    connect();
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const r = await fetch("/api/auth/" + (signup ? "signup" : "login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (r.status === 429) throw Error("Too many attempts. Wait a minute.");
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      sessionStorage.setItem("token", data.token);
      setName(data.user.name);
      dialog.current?.close();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please retry");
    }
  }
  const b = balls[0];
  const current = balls.filter(
    (x) => x.cycle === b.cycle && x.innings === b.innings,
  );
  const player = (i: number) => players[(b.innings - 1) * 11 + i];
  return (
    <>
      <header>
        <nav>
          <strong>
            <Radio />
            krikbuzz <em>LIVE</em>
          </strong>
          <button
            className="mode"
            aria-label={light ? "Use dark theme" : "Use light theme"}
            onClick={() => toggle(!light)}
          >
            {light ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          <button
            onClick={() => {
              if (name) {
                sessionStorage.clear();
                setName("");
              } else dialog.current?.showModal();
            }}
          >
            {name ? "Sign out" : "Sign in"} <ArrowUpRight size={16} />
          </button>
        </nav>
      </header>
      <main>
        <div className="row">
          <h1>Match centre</h1>{" "}
          <div className="switcher" aria-label="Match source" role="group">
            <a href="#demo" aria-current={!real ? "page" : undefined}>
              Live demo
            </a>
            <a href="#matches" aria-current={real ? "page" : undefined}>
              Real matches
            </a>
          </div>
          {!real && <small role="status">● {status}</small>}
        </div>
        {!real && (
          <Alerts
            key={name}
            signedIn={!!name}
            login={() => dialog.current?.showModal()}
          />
        )}
        {real ? (
          <Fixtures />
        ) : !b ? (
          <section className="skeleton" role="status">
            Waiting for the next delivery…
          </section>
        ) : (
          <>
            {status !== "Live" && stamp && (
              <p role="status">
                Saved demo score · {new Date(stamp).toLocaleString("en-IN")} ·
                Waiting for live updates
              </p>
            )}
            <div className="dashboard">
              <div className="primary">
                {" "}
                <section className="hero">
                  <label>
                    T20 &nbsp; / &nbsp; DEMO MATCH {b.cycle} &nbsp; / &nbsp;
                    INNINGS {b.innings}
                  </label>
                  <h2>
                    <Crest wave={b.innings === 1} />
                    {teams[b.innings - 1]} <span>vs</span>
                    <Crest wave={b.innings === 2} />
                    {teams[2 - b.innings]}
                  </h2>
                  <div aria-live="polite" className="score">
                    {b.totalRuns}
                    <i>/</i>
                    {b.wickets} <span>{b.overs} ov</span>
                  </div>
                  <p>
                    Run rate <b>{b.runRate.toFixed(2)}</b>{" "}
                    {b.target > 0 && (
                      <>
                        {" "}
                        · Target <b>{b.target}</b>{" "}
                        {b.requiredRate != null && (
                          <>
                            {" "}
                            · Required <b>{b.requiredRate.toFixed(2)}</b>
                          </>
                        )}
                      </>
                    )}
                  </p>
                  <p>
                    Extras <b>{b.extras ?? 0}</b> · Partnership{" "}
                    <b>{b.partnership ?? 0}</b>{" "}
                    {b.freeHit && <small>Free hit</small>}
                  </p>
                  {b.ended && (
                    <b>
                      {!b.target
                        ? "Innings complete"
                        : b.totalRuns >= b.target
                          ? "Pune Falcons win"
                          : b.totalRuns === b.target - 1
                            ? "Match tied"
                            : "Mumbai Waves win"}
                    </b>
                  )}
                  <div className="strip">
                    <label>OVER {b.over}</label>
                    {current
                      .filter((x) => x.over === b.over)
                      .reverse()
                      .map((x) => (
                        <Chip key={x.seq} ball={x} />
                      ))}
                    <b className="over-total">{b.overRuns} runs</b>
                  </div>
                  {status === "Live" && ["W", "4", "6"].includes(b.outcome) && (
                    <div key={b.seq} data-result={b.outcome} className="moment">
                      {b.isWicket ? "WICKET" : b.runs === 6 ? "SIX" : "FOUR"}
                    </div>
                  )}
                </section>
                <section className="card">
                  <h3>Batting scorecard</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>Batter</th>
                        <th>R</th>
                        <th>B</th>
                        <th>SR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {b.batters.map((v, i) =>
                        v.balls || i === b.striker || i === b.partner ? (
                          <tr key={i}>
                            <td>
                              {player(i)}
                              {!b.ended && i === b.striker ? " *" : ""}
                            </td>
                            <td>{v.runs}</td>
                            <td>{v.balls}</td>
                            <td>
                              {v.balls
                                ? ((100 * v.runs) / v.balls).toFixed(1)
                                : "—"}
                            </td>
                          </tr>
                        ) : null,
                      )}
                    </tbody>
                  </table>
                  <h3 style={{ marginTop: 22 }}>Bowling</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>Bowler</th>
                        <th>O</th>
                        <th>R</th>
                        <th>W</th>
                        <th>Econ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {b.bowlers?.map((v, i) => (
                        <tr key={i}>
                          <td>{players[(2 - b.innings) * 11 + 6 + i]}</td>
                          <td>
                            {Math.floor(v.balls / 6)}.{v.balls % 6}
                          </td>
                          <td>{v.runs}</td>
                          <td>{v.wickets}</td>
                          <td>
                            {v.balls
                              ? ((v.runs * 6) / v.balls).toFixed(1)
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <Trend balls={current} />
                </section>
                <section>
                  <h3>
                    <Activity size={19} /> Ball by ball
                  </h3>
                  {current.slice(0, 10).map((x) => (
                    <div className="line" data-seq={x.seq} key={x.seq}>
                      <time>{x.overs}</time>
                      <Chip ball={x} />
                      <div>
                        <b>{player(x.batter)}</b>
                        <p>
                          {x.commentary}{" "}
                          {x.source === "model" && <small>AI</small>}
                        </p>
                      </div>
                      <time className="ml-auto">
                        {x.totalRuns}/{x.wickets}
                      </time>
                    </div>
                  ))}
                </section>
              </div>
              <aside>
                <FanZone
                  ball={b}
                  name={name}
                  login={() => dialog.current?.showModal()}
                />
                <Ask
                  name={name}
                  login={() => dialog.current?.showModal()}
                  report={report}
                />
                <Chat
                  messages={messages}
                  name={name}
                  login={() => dialog.current?.showModal()}
                  receive={receive}
                  historyError={historyError}
                />
              </aside>
              <Dock />{" "}
            </div>
          </>
        )}
      </main>
      <dialog ref={dialog}>
        <form onSubmit={submit}>
          <div className="row">
            <h3>{signup ? "Create account" : "Sign in"}</h3>
            <button
              type="button"
              aria-label="Close"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          {signup && (
            <input required name="name" aria-label="Name" placeholder="Name" />
          )}
          <input
            required
            name="email"
            type="email"
            aria-label="Email"
            placeholder="Email"
          />
          <input
            required
            name="password"
            type="password"
            minLength={8}
            aria-label="Password"
            placeholder="Password · 8+ characters"
          />
          <p role="alert">{error}</p>
          <button>Continue</button>
          <button
            type="button"
            onClick={() => {
              setSignup(!signup);
              setError("");
            }}
          >
            {signup ? "Use existing account" : "Create account"}
          </button>
        </form>
      </dialog>
    </>
  );
}
function Chip({ ball }: { ball: Ball }) {
  return (
    <div className="chip" data-result={ball.outcome}>
      {ball.outcome}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
