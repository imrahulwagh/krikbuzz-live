import { useEffect, useState } from "react";
import { ArrowUpRight, CalendarDays } from "lucide-react";
import type { fixtures } from "../../server/src/fixtures";

const series = [
  { day: 22, city: "Rajkot", link: "237265/india-vs-sri-lanka" },
  { day: 24, city: "Cuttack", link: "237266/More" },
  {
    day: 27,
    city: "Pune",
    link: "a22a8c66-5014-4f14-9ce8-dd38bb7f6c5a/More/news",
  },
];
const ist = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});
type Feed = Awaited<ReturnType<typeof fixtures>>;
export function Fixtures() {
  const [feed, set] = useState<Feed>();
  const [now, tick] = useState(Date.now);
  const [query, search] = useState("");
  const [filter, select] = useState("All");
  const [failed, fail] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      if (document.hidden) return;
      tick(Date.now());
      try {
        const r = await fetch("/api/fixtures", { signal: controller.signal });
        if (!r.ok) throw Error();
        set(await r.json());
        fail(false);
      } catch {
        if (!controller.signal.aborted) fail(true);
      }
    }
    refresh();
    const timer = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      controller.abort();
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const games =
    feed?.matches.filter(
      (m) =>
        (filter === "All" || m.phase === filter) &&
        m.teams.join(" vs ").toLowerCase().includes(query.trim().toLowerCase()),
    ) ?? [];
  const delayed = failed || feed?.state !== "ready";
  return (
    <div className="fixtures">
      <section>
        <h3>
          <CalendarDays size={20} /> India vs Sri Lanka
        </h3>
        <p>Men’s T20I series · December 2026 · Official BCCI schedule</p>
        <div className="series">
          {series.map(({ day, city, link }, i) => {
            const minutes = Math.ceil(
              (Date.UTC(2026, 11, day, 13, 30) - now) / 60000,
            );
            return (
              <a
                key={day}
                href={"https://www.bcci.tv/matches/" + link}
                target="_blank"
                rel="noreferrer"
              >
                <small>
                  T20I {i + 1} · {city}
                </small>
                <b>{day} Dec · 7:00 PM IST</b>
                <p>
                  {minutes > 0 && minutes <= 360
                    ? "Starts in " +
                      Math.floor(minutes / 60) +
                      "h " +
                      (minutes % 60) +
                      "m"
                    : "Scheduled start"}
                </p>
                <div>
                  Open BCCI <ArrowUpRight size={16} />
                </div>
              </a>
            );
          })}
        </div>
      </section>
      <section>
        <h3>Match scores</h3>
        <p role="status">
          {failed
            ? "Connection lost. Retrying…"
            : !feed
              ? "Loading scores…"
              : feed.state === "disabled"
                ? "Scores are off. Add CRICKETDATA_KEY to the server .env and restart to enable them."
                : feed.state === "limit"
                  ? "Daily request limit reached."
                  : feed.state === "waiting"
                    ? "Waiting for the next refresh…"
                    : feed.state === "unavailable"
                      ? "Score feed unavailable. Check provider access."
                      : "CricketData · Scores may be delayed."}
        </p>
        {feed?.fetchedAt && (
          <p>
            {delayed ? "Last saved" : "Fetched"} · {ist.format(feed.fetchedAt)}{" "}
            IST
          </p>
        )}
        {!!feed?.matches.length && (
          <>
            <input
              type="search"
              aria-label="Search teams"
              placeholder="Search teams, e.g. India"
              style={{ width: "100%", marginTop: 14 }}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <div className="prompts">
              {["All", "In play", "Upcoming", "Finished"].map((x) => (
                <button
                  key={x}
                  aria-pressed={x === filter}
                  onClick={() => select(x)}
                >
                  {x}
                </button>
              ))}
            </div>
            {!games.length && <p>No matching fixtures in this update.</p>}
            <div className="games">
              {games.map((g) => (
                <article key={g.id}>
                  <small>
                    {delayed ? "Saved snapshot" : g.phase} · {g.format}
                  </small>
                  <h3>{g.teams.join(" vs ")}</h3>
                  <p>
                    {ist.format(g.time)} IST {g.venue && " · " + g.venue}
                  </p>
                  {g.scoreText?.map((s, i) => (
                    <div className="innings" key={i}>
                      {s.team}
                      <b>{s.text}</b>
                    </div>
                  ))}
                  {g.score.map((s, i) => (
                    <div className="innings" key={i}>
                      {s.inning}
                      <b>
                        {s.r}/{s.w} ({s.o} ov)
                      </b>
                    </div>
                  ))}
                  <p>{g.status}</p>
                </article>
              ))}
            </div>
          </>
        )}
        {feed?.state === "ready" && !feed.matches.length && (
          <p>No matches reported.</p>
        )}
        <footer>
          Source ·{" "}
          <a href="https://cricketdata.org/" target="_blank" rel="noreferrer">
            CricketData
          </a>{" "}
          · Read-only scores. Predictions, chat and questions are available in
          the demo.
        </footer>
      </section>
    </div>
  );
}
