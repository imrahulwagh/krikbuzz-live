import {
  Activity,
  ChartColumn,
  MessagesSquare,
  Sparkles,
  Target,
  Table2,
} from "lucide-react";
export function Crest({ wave }: { wave: boolean }) {
  return (
    <svg aria-hidden="true" width="38" height="42" viewBox="0 0 40 44">
      <path
        d="M2 6L20 1L38 6V21Q37 34 20 43Q3 34 2 21Z"
        fill={wave ? "#65e7ff" : "#ffb865"}
      />
      <path
        fill="#082138"
        d={
          wave
            ? "M5 24Q17 4 32 14Q22 12 21 23Q26 29 35 20Q29 38 15 28Q10 23 5 24M9 30Q16 32 24 35L19 38Z"
            : "M5 10L34 13L25 18L34 20L18 34L21 23L10 20L19 18Z"
        }
      />
    </svg>
  );
}
export function Dock() {
  return (
    <nav className="dock" aria-label="Match sections">
      {(
        [
          ["Score", ".hero", Activity],
          ["Card", ".card", Table2],
          ["Predict", ".fan", Target],
          ["Ask", ".ask", Sparkles],
          ["Chat", ".chat", MessagesSquare],
        ] as const
      ).map(([name, target, Icon]) => (
        <button
          key={name}
          aria-label={"Jump to " + name}
          onClick={() => {
            const el = document.querySelector<HTMLElement>(target);
            if (el) {
              el.tabIndex = -1;
              el.focus({ preventScroll: true });
              el.scrollIntoView();
            }
          }}
        >
          <Icon size={19} />
          {name}
        </button>
      ))}
    </nav>
  );
}
export function Trend({
  balls,
}: {
  balls: { over: number; overRuns: number }[];
}) {
  const rows = Array.from(
    new Map([...balls].reverse().map((b) => [b.over, b.overRuns])),
  ).slice(-6);
  const peak = Math.max(8, ...rows.map((r) => r[1]));
  return (
    <div className="trend">
      <h3>
        <ChartColumn size={18} /> Runs by over
      </h3>
      <div className="bars">
        {rows.map(([o, r]) => (
          <div key={o} aria-label={"Over " + o + ", " + r + " runs"}>
            <b>{r}</b>
            <div style={{ height: 3 + (44 * r) / peak }} />
            <time>Ov {o}</time>
          </div>
        ))}
      </div>
    </div>
  );
}
