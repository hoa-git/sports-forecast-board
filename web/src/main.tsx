import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Matchup } from "./Matchup";
import { ProbBar } from "./ProbBar";
import { TrackRecord } from "./TrackRecord";
import { type Game, type League, pct, split, team, when } from "./data";
import "./style.css";

const SPORTS = { nfl: { file: "nfl", zone: "America/New_York" }, epl: { file: "epl", zone: "Europe/London" } } as const;
type Sport = keyof typeof SPORTS;

function GameRow({ g, zone, on, pick }: { g: Game; zone: string; on: boolean; pick: () => void }) {
  const [h, d, a] = split(g.p.blend!);
  const side = (t: string, p: number, s?: number, won?: boolean) => (
    <span className="side"><b className={won ? "won" : ""}>{team(t)}</b>{s !== undefined && <i>{s}</i>}<em>{pct(p)}</em></span>
  );
  return (
    <button className={on ? "game on" : "game"} aria-pressed={on} onClick={pick}>
      <small>{when(g, zone)}{g.score ? " · Final" : ""}</small>
      {side(g.away, a, g.score?.[1], g.score && g.score[1] > g.score[0])}
      {side(g.home, h, g.score?.[0], g.score && g.score[0] > g.score[1])}
      <ProbBar p={g.p.blend!} />
      {d > 0 && <small>Draw {pct(d)}</small>}
    </button>
  );
}

function App() {
  const [sport, setSport] = useState<Sport>("nfl");
  const [data, setData] = useState<Partial<Record<Sport, League>>>({});
  const [week, setWeek] = useState<Partial<Record<Sport, number>>>({});
  const [gameId, setGameId] = useState<string>();
  const [error, setError] = useState(false);
  const L = data[sport];
  const zone = SPORTS[sport].zone;

  useEffect(() => {
    if (data[sport]) return;
    setError(false);
    fetch(`./data/${SPORTS[sport].file}.json`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((j: League) => setData((o) => ({ ...o, [sport]: j }))).catch(() => setError(true));
  }, [sport, data]);

  const weeks = useMemo(() => (L ? [...new Set(L.games.map((g) => g.week))].sort((x, y) => x - y) : []), [L]);
  const next = L?.games.find((g) => !g.score)?.week ?? weeks[weeks.length - 1];
  const wk = week[sport] ?? next;
  // Games still to play come first, then results.
  const games = (L?.games.filter((g) => g.week === wk) ?? []).sort((x, y) => +!!x.score - +!!y.score);
  const game = games.find((g) => g.id === gameId) ?? games.find((g) => !g.score) ?? games[0];

  return (
    <>
      <header>
        <h1>Forecast board</h1>
        <div className="seg" role="group" aria-label="Sport">
          {(Object.keys(SPORTS) as Sport[]).map((s) => <button key={s} aria-pressed={s === sport} onClick={() => setSport(s)}>{s === "nfl" ? "NFL" : "Premier League"}</button>)}
        </div>
        {L && (
          <div className="week">
            <button aria-label="Previous week" disabled={wk === weeks[0]} onClick={() => setWeek({ ...week, [sport]: wk - 1 })}>‹</button>
            <select aria-label="Week" value={wk} onChange={(e) => setWeek({ ...week, [sport]: +e.target.value })}>
              {weeks.map((w) => <option key={w} value={w}>{sport === "nfl" ? "Week" : "Matchday"} {w}</option>)}
            </select>
            <button aria-label="Next week" disabled={wk === weeks[weeks.length - 1]} onClick={() => setWeek({ ...week, [sport]: wk + 1 })}>›</button>
          </div>
        )}
      </header>
      {error && <p className="note">The forecast file did not load. Reload the page to try again.</p>}
      {!L && !error && <p className="note">Loading forecasts…</p>}
      {L && (
        <main>
          {sport === "epl" && <p className="note wide">2025/26 season replay: each forecast was made using only matches played before that day, then compared with the real result.</p>}
          <nav aria-label="Games">{games.map((g) => <GameRow key={g.id} g={g} zone={zone} on={g === game} pick={() => setGameId(g.id)} />)}</nav>
          <div className="content">
            {game && <Matchup key={sport} L={L} g={game} zone={zone} />}
            <TrackRecord L={L} />
          </div>
          <footer>
            Data: {L.source}, updated {new Date(`${L.asOf}T12:00:00`).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}. Models are simple examples written in Python for this demo; they are here to feed the charts, not as betting advice. Times are in your time zone.
          </footer>
        </main>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
