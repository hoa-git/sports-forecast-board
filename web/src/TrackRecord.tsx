import { Chart, axis, tip } from "./Chart";
import { MODEL, type League, pct, team } from "./data";

export function TrackRecord({ L }: { L: League }) {
  const best = [...L.models].sort((a, b) => L.record[a].brier - L.record[b].brier)[0];
  const n = L.record.blend.n;
  // With two outcomes the bins below 50% only mirror the ones above, so show the favorite's side.
  const cal = (m: (typeof L.models)[number]) => L.record[m].calibration.filter((b) => b[0] >= 10 && (L.outcomes === 3 || b[1] >= 0.5));
  const lo = L.outcomes === 3 ? 0 : 0.5;
  const done = L.games.filter((g) => g.score);
  const lim = L.outcomes === 3 ? 6 : 45;
  const ranks = Object.keys(L.teams).map((t) => { const e = L.elo[t].filter((x) => x[0] >= `${L.season}-08-01`); return { t, now: e[e.length - 1][1], was: e[Math.max(0, e.length - 6)][1], s: L.teams[t] }; }).sort((a, b) => b.now - a.now);
  return (
    <>
      <h2>How good are the forecasts?</h2>
      <div className="record">
        <section>
          <h3>{MODEL[best].name} is closest so far</h3>
          <p className="sub">{n} finished games. Lower error is better.</p>
          <table>
            <thead><tr><th>Model</th><th>{L.outcomes === 3 ? "Picked the result" : "Picked the winner"}</th><th>Error (Brier)</th></tr></thead>
            <tbody>{L.models.map((m) => (
              <tr key={m} className={m === best ? "best" : ""}><td><i className={m === "market" ? "dot sq" : "dot"} style={{ background: `var(${MODEL[m].color})` }} />{MODEL[m].name}<small>{MODEL[m].about}</small></td><td>{pct(L.record[m].accuracy)}</td><td>{L.record[m].brier.toFixed(3)}</td></tr>
            ))}</tbody>
          </table>
        </section>
        <section>
          <h3>When a model says 70%, does it happen 70% of the time?</h3>
          <p className="sub">On the dashed line, yes. Above it the model was too careful, below it too sure.</p>
          <Chart height={250} label="Calibration of each model" option={(ink) => ({
            grid: { left: 44, right: 14, top: 10, bottom: 40 },
            tooltip: { ...tip(ink), formatter: (p: any) => `${p.seriesName}<br>Said ${pct(p.value[0])}, happened ${pct(p.value[1])}<br>${p.value[2]} forecasts` },
            xAxis: axis(ink, { type: "value", min: lo, max: 1, name: "Forecast", nameLocation: "middle", nameGap: 26, splitLine: { show: false }, axisLabel: { color: ink("--ink2"), fontSize: 11, formatter: pct } }),
            yAxis: axis(ink, { type: "value", min: lo === 0 ? 0 : 0.4, max: 1, axisLabel: { color: ink("--ink2"), fontSize: 11, formatter: pct } }),
            series: L.models.map((m, i) => ({
              name: MODEL[m].name, type: "line", data: cal(m).map((b) => [b[1], b[2], b[0]]), symbol: m === "market" ? "rect" : "circle", symbolSize: 9,
              lineStyle: { width: 2, color: ink(MODEL[m].color) }, itemStyle: { color: ink(MODEL[m].color), borderColor: ink("--card"), borderWidth: 2 },
              ...(i === 0 ? { markLine: { silent: true, symbol: "none", label: { show: false }, lineStyle: { color: ink("--ink2"), type: [6, 4], width: 1.5 }, data: [[{ coord: [lo, lo] }, { coord: [1, 1] }]] } } : {}),
            })),
          })} />
          <p className="key">{L.models.map((m) => <span key={m}><i className={m === "market" ? "sq" : ""} style={{ background: `var(${MODEL[m].color})` }} />{MODEL[m].name}</span>)}</p>
        </section>
        <section>
          <h3>Projected and real margins</h3>
          <p className="sub">One dot per game, home side minus away side (points model). Real games vary far more than any projection.</p>
          <Chart height={250} label="Projected margin against real margin for each finished game" option={(ink) => ({
            grid: { left: 44, right: 14, top: 10, bottom: 40 },
            tooltip: { ...tip(ink), formatter: (p: any) => { const g = done[p.dataIndex]; return `${team(g.away)} ${g.score![1]}, ${team(g.home)} ${g.score![0]}<br>Projected ${g.proj[1]} to ${g.proj[0]}`; } },
            xAxis: axis(ink, { type: "value", name: "Projected margin", nameLocation: "middle", nameGap: 26, splitLine: { show: false } }),
            yAxis: axis(ink, { type: "value", min: -lim, max: lim, interval: lim / 3 }),
            series: [{ type: "scatter", symbolSize: 8, itemStyle: { color: ink("--m2"), opacity: 0.6 }, data: done.map((g) => [+(g.proj[0] - g.proj[1]).toFixed(2), Math.max(-lim, Math.min(lim, g.score![0] - g.score![1]))]) }],
          })} />
        </section>
        <section>
          <h3>Strongest teams</h3>
          <p className="sub">By Elo rating, with the change over the last 5 games</p>
          <div className="scroll"><table>
            <thead><tr><th>Team</th><th>Record</th><th>Rating</th><th>Last 5</th></tr></thead>
            <tbody>{ranks.map((r, i) => { const c = Math.round(r.now - r.was); return (
              <tr key={r.t}><td>{i + 1}. {team(r.t)}</td><td>{L.outcomes === 3 ? `${r.s.w}-${r.s.d}-${r.s.l}` : `${r.s.w}-${r.s.l}${r.s.d ? `-${r.s.d}` : ""}`}</td><td>{r.now}</td><td>{c > 0 ? `▲ ${c}` : c < 0 ? `▼ ${-c}` : "0"}</td></tr>
            ); })}</tbody>
          </table></div>
        </section>
      </div>
    </>
  );
}
