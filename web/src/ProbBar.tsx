import { pct, split } from "./data";

/** Away, draw, home as one bar; same order as "away at home" in the titles. */
export function ProbBar({ p, tall }: { p: number[]; tall?: boolean }) {
  const [h, d, a] = split(p);
  const parts = [["away", a], ["draw", d], ["home", h]] as const;
  return (
    <div className={tall ? "bar tall" : "bar"} aria-hidden="true">
      {parts.filter((x) => x[1] > 0).map(([k, v]) => <span key={k} className={k} style={{ flexGrow: v }}>{tall && v > 0.12 ? pct(v) : ""}</span>)}
    </div>
  );
}
