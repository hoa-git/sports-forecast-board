import { Chart, axis, tip } from "./Chart";
import { MODEL, type Game, type League, type TeamStats, normPdf, pct, poisson, split, team, when } from "./data";
import { ProbBar } from "./ProbBar";

const Key = ({ away, home, draw }: { away: string; home: string; draw?: boolean }) => (
  <p className="key"><span><i className="away" />{team(away)}</span>{draw && <span><i className="draw" />Draw</span>}<span><i className="home" />{team(home)}</span></p>
);

/** One dot per model on a 0 to 100% scale, so agreement or disagreement is visible at once. */
function ModelStrip({ L, g }: { L: League; g: Game }) {
  const list = L.models.filter((m) => g.p[m]);
  const v = list.filter((m) => m !== "blend").map((m) => g.p[m]![0]);
  const gap = Math.max(...v) - Math.min(...v);
  return (
    <section>
      <h3>{gap < 0.05 ? "The forecasts agree" : `The forecasts differ by ${Math.round(gap * 100)} points`}</h3>
      <p className="sub">Chance that {team(g.home)} win, by model</p>
      <div className="strip">
        {list.map((m) => (
          <div key={m} title={MODEL[m].about}>
            <span>{MODEL[m].name}</span>
            <span className="track"><i style={{ left: `${g.p[m]![0] * 100}%`, background: `var(${MODEL[m].color})` }} className={m === "market" ? "sq" : ""} /></span>
            <b>{pct(g.p[m]![0])}</b>
          </div>
        ))}
        <div className="scale"><span /><span><em>0%</em><em>50%</em><em>100%</em></span><b /></div>
      </div>
    </section>
  );
}

/** Two-outcome sports: the spread of likely margins. */
function MarginCurve({ g }: { g: Game }) {
  const mu = g.proj[0] - g.proj[1], sd = g.sd!;
  const xs = Array.from({ length: 81 }, (_, i) => i - 40);
  const side = (keep: (x: number) => boolean) => xs.map((x) => [x, keep(x) ? normPdf(x, mu, sd) : null]);
  const lead = mu >= 0 ? g.home : g.away;
  const close = xs.filter((x) => Math.abs(x) <= 3).reduce((s, x) => s + normPdf(x, mu, sd), 0);
  return (
    <section>
      <h3>{team(lead)} by {Math.abs(mu).toFixed(1)}, with a wide range around it</h3>
      <p className="sub">Likely final margins (points model). About {pct(close)} chance of a game within 3 points.</p>
      <Chart height={190} label={`Curve of likely margins, centered on ${team(lead)} by ${Math.abs(mu).toFixed(1)}`} option={(ink) => ({
        grid: { left: 8, right: 8, top: 12, bottom: 24 },
        tooltip: { trigger: "axis", ...tip(ink), formatter: (p: any) => { const x = p[0].value[0]; const n = normPdf(x, mu, sd); return `${x === 0 ? "Tie at the end of regulation" : `${team(x > 0 ? g.home : g.away)} by ${Math.abs(x)}`}: ${(n * 100).toFixed(1)}%`; } },
        xAxis: axis(ink, { type: "value", min: -40, max: 40, interval: 10, splitLine: { show: false }, axisLabel: { color: ink("--ink2"), fontSize: 11, formatter: (x: number) => (x === 0 ? "Even" : x % 20 ? "" : `${x > 0 ? (g.home.length > 3 ? team(g.home) : g.home) : g.away} +${Math.abs(x)}`) } }),
        yAxis: { show: false, type: "value" },
        series: [
          { type: "line", data: side((x) => x <= 0), showSymbol: false, lineStyle: { width: 2, color: ink("--away") }, itemStyle: { color: ink("--away") }, areaStyle: { color: ink("--away"), opacity: 0.18 },
            markLine: { silent: true, symbol: "none", label: { show: false }, lineStyle: { color: ink("--axis"), type: "solid", width: 1 }, data: [{ xAxis: 0 }] } },
          { type: "line", data: side((x) => x >= 0), showSymbol: false, lineStyle: { width: 2, color: ink("--home") }, itemStyle: { color: ink("--home") }, areaStyle: { color: ink("--home"), opacity: 0.18 } },
        ],
      })} />
      <Key away={g.away} home={g.home} />
    </section>
  );
}

/** Soccer: a grid of exact scores says more than a margin curve. */
function ScoreGrid({ g }: { g: Game }) {
  const N = 6;
  const cells = Array.from({ length: N * N }, (_, i) => { const h = i % N, a = Math.floor(i / N); return [h, a, poisson(h, g.proj[0]) * poisson(a, g.proj[1])]; });
  const top = [...cells].sort((x, y) => y[2] - x[2])[0];
  return (
    <section>
      <h3>Most likely score: {team(g.home)} {top[0]}, {team(g.away)} {top[1]}</h3>
      <p className="sub">Chance of each exact score. Even the top one is only {pct(top[2])}.</p>
      <Chart height={250} label="Grid of exact score chances" option={(ink) => ({
        grid: { left: 34, right: 8, top: 8, bottom: 40 },
        tooltip: { ...tip(ink), formatter: (p: any) => `${team(g.home)} ${p.value[0]}, ${team(g.away)} ${p.value[1]}: ${(p.value[2] * 100).toFixed(1)}%` },
        visualMap: { show: false, min: 0, max: top[2], dimension: 2, inRange: { color: [ink("--seq0"), ink("--seq1"), ink("--seq2")] } },
        xAxis: axis(ink, { type: "category", data: ["0", "1", "2", "3", "4", "5"], name: `${team(g.home)} goals`, nameLocation: "middle", nameGap: 24, splitLine: { show: false } }),
        yAxis: axis(ink, { type: "category", data: ["0", "1", "2", "3", "4", "5"], name: `${team(g.away)} goals`, nameLocation: "middle", nameGap: 20, splitLine: { show: false } }),
        series: [{ type: "heatmap", data: cells.map((c) => ({ value: c, label: { color: c[2] > top[2] * 0.8 ? "#fff" : ink("--ink") } })), itemStyle: { borderColor: ink("--card"), borderWidth: 2, borderRadius: 4 }, label: { show: true, fontSize: 11, formatter: (p: any) => (p.value[2] >= 0.02 ? `${Math.round(p.value[2] * 100)}%` : "") } }],
      })} />
    </section>
  );
}

function Compare({ L, g }: { L: League; g: Game }) {
  // Only games before this one, so a finished game is never described with its own result.
  const before = (t: string) => (L.teams[t] as TeamStats).form.filter((f) => f[0] < g.date);
  const A = before(g.away), H = before(g.home);
  if (!A.length || !H.length) return null;
  const avg = (f: TeamStats["form"], i: 1 | 2) => f.reduce((s, x) => s + x[i], 0) / f.length;
  const wins = (f: TeamStats["form"]) => f.filter((x) => x[1] > x[2]).length / f.length;
  const rows: [string, number, number, (x: number) => string, boolean][] = [
    [`${L.unit === "points" ? "Points" : "Goals"} scored per game`, avg(A, 1), avg(H, 1), (x) => x.toFixed(1), true],
    [`${L.unit === "points" ? "Points" : "Goals"} allowed per game`, avg(A, 2), avg(H, 2), (x) => x.toFixed(1), false],
    ["Games won", wins(A), wins(H), pct, true],
    ["Won in the last 5", wins(A.slice(-5)), wins(H.slice(-5)), pct, true],
  ];
  return (
    <section>
      <h3>Season so far</h3>
      <p className="sub">Before this game. The better number is in bold.</p>
      <div className="cmp">
        {rows.map(([name, a, h, f, high]) => {
          const m = Math.max(a, h) || 1, aBest = high ? a > h : a < h, hBest = high ? h > a : h < a;
          return (
            <div key={name}>
              <span className={aBest ? "best" : ""}>{f(a)}</span><span className="l"><i className="away" style={{ width: `${(a / m) * 100}%` }} /></span>
              <span className="name">{name}</span>
              <span className="r"><i className="home" style={{ width: `${(h / m) * 100}%` }} /></span><span className={hBest ? "best" : ""}>{f(h)}</span>
            </div>
          );
        })}
      </div>
      <Key away={g.away} home={g.home} />
    </section>
  );
}

function Strength({ L, g }: { L: League; g: Game }) {
  const from = `${L.season}-08-01`;
  const line = (t: string) => L.elo[t].filter((x) => x[0] >= from && x[0] < g.date);
  const a = line(g.away), h = line(g.home);
  if (a.length < 2 || h.length < 2) return null;
  const s = (t: string, d: [string, number][], c: string) => ({ name: team(t), color: c, d });
  return (
    <section>
      <h3>Team strength this season</h3>
      <p className="sub">Elo rating after each game. 1500 is about average.</p>
      <Chart height={190} label="Elo rating of both teams by date" option={(ink) => ({
        grid: { left: 40, right: 12, top: 10, bottom: 24 },
        tooltip: { trigger: "axis", ...tip(ink), formatter: (p: any) => p.map((x: any) => `${x.marker}${x.seriesName} ${x.value[1]}`).join("<br>") },
        xAxis: axis(ink, { type: "time", splitLine: { show: false }, axisLabel: { color: ink("--ink2"), fontSize: 11, formatter: "{MMM} {d}", hideOverlap: true } }),
        yAxis: axis(ink, { type: "value", scale: true, splitNumber: 4, axisLabel: { color: ink("--ink2"), fontSize: 11, formatter: (v: number) => String(v) } }),
        series: [s(g.away, a, "--away"), s(g.home, h, "--home")].map((x) => ({
          name: x.name, type: "line", data: x.d, symbolSize: 8, showSymbol: false, lineStyle: { width: 2, color: ink(x.color) }, itemStyle: { color: ink(x.color) },
        })),
      })} />
      <Key away={g.away} home={g.home} />
    </section>
  );
}

export function Matchup({ L, g, zone }: { L: League; g: Game; zone: string }) {
  const [h, d, a] = split(g.p.blend!);
  const fav = h >= a ? g.home : g.away, p = Math.max(h, a);
  const won = g.score && (g.score[0] === g.score[1] ? null : g.score[0] > g.score[1] ? g.home : g.away);
  return (
    <article>
      <div className="lead">
        <p className="sub">{when(g, zone)}{g.neutral ? " · neutral field" : ""}</p>
        <h2>{team(g.away)} at {team(g.home)}</h2>
        <div className="hero"><b>{pct(p)}</b><span>chance {team(fav)} win<br /><small>Blend of both models</small></span></div>
        <ProbBar p={g.p.blend!} tall />
        <Key away={g.away} home={g.home} draw={d > 0} />
        <dl>
          <div><dt>Projected</dt><dd>{team(g.away)} {g.proj[1].toFixed(1)}, {team(g.home)} {g.proj[0].toFixed(1)}</dd></div>
          {g.score && <div><dt>Final</dt><dd>{team(g.away)} {g.score[1]}, {team(g.home)} {g.score[0]}</dd></div>}
          {g.score && <div><dt>Forecast</dt><dd>{won === fav ? "✓ Favorite won" : won === null ? "✕ Drawn, favorite did not win" : "✕ Favorite lost"}</dd></div>}
        </dl>
      </div>
      <ModelStrip L={L} g={g} />
      {L.outcomes === 2 ? <MarginCurve g={g} /> : <ScoreGrid g={g} />}
      <Compare L={L} g={g} />
      <Strength L={L} g={g} />
    </article>
  );
}
