export type ModelId = "elo" | "points" | "blend" | "market";
export interface Game {
  id: string; season: number; week: number; date: string; time: string;
  home: string; away: string; neutral: boolean;
  /** One number = home win. Three numbers = home win, draw, away win. */
  p: Partial<Record<ModelId, number[]>>;
  proj: [number, number]; sd?: number; score?: [number, number];
}
export interface TeamStats { w: number; d: number; l: number; pf: number; pa: number; form: [string, number, number, string][] }
export interface ModelRecord { n: number; accuracy: number; brier: number; calibration: [number, number, number][] }
export interface League {
  label: string; outcomes: 2 | 3; unit: string; source: string; asOf: string; season: number; models: ModelId[];
  games: Game[]; elo: Record<string, [string, number][]>; teams: Record<string, TeamStats>; record: Record<ModelId, ModelRecord>;
}

export const MODEL: Record<ModelId, { name: string; about: string; color: string }> = {
  elo: { name: "Elo", about: "Team strength updated after every game", color: "--m1" },
  points: { name: "Points model", about: "Attack and defense ratings, recent games count more", color: "--m2" },
  blend: { name: "Blend", about: "Average of the two models", color: "--m3" },
  market: { name: "Betting market", about: "Moneyline odds with the margin removed", color: "--ink2" },
};

const NFL: Record<string, string> = {
  ARI: "Cardinals", ATL: "Falcons", BAL: "Ravens", BUF: "Bills", CAR: "Panthers", CHI: "Bears", CIN: "Bengals", CLE: "Browns",
  DAL: "Cowboys", DEN: "Broncos", DET: "Lions", GB: "Packers", HOU: "Texans", IND: "Colts", JAX: "Jaguars", KC: "Chiefs",
  LA: "Rams", LAC: "Chargers", LV: "Raiders", MIA: "Dolphins", MIN: "Vikings", NE: "Patriots", NO: "Saints", NYG: "Giants",
  NYJ: "Jets", PHI: "Eagles", PIT: "Steelers", SEA: "Seahawks", SF: "49ers", TB: "Buccaneers", TEN: "Titans", WAS: "Commanders",
};
export const team = (t: string) => NFL[t] ?? t;
export const pct = (x: number) => `${Math.round(x * 100)}%`;
/** [home, draw, away]; draw is 0 for two-outcome sports. */
export const split = (p: number[]): [number, number, number] => (p.length === 1 ? [p[0], 0, 1 - p[0]] : [p[0], p[1], p[2]]);

/** Kickoff in the viewer's own time zone. Source times are venue-league local (US Eastern or UK). */
export function kickoff(g: Game, zone: string): Date | null {
  if (!g.time) return null;
  const guess = new Date(`${g.date}T${g.time}:00Z`);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" })
    .formatToParts(guess).map((x) => [x.type, x.value]));
  const seen = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return new Date(guess.getTime() + (guess.getTime() - seen));
}
export function when(g: Game, zone: string) {
  const d = kickoff(g, zone);
  if (!d) return new Date(`${g.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  return d.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export const normPdf = (x: number, mu: number, sd: number) => Math.exp(-((x - mu) ** 2) / (2 * sd * sd)) / (sd * Math.sqrt(2 * Math.PI));
export const poisson = (k: number, l: number) => { let f = 1; for (let i = 2; i <= k; i++) f *= i; return (Math.exp(-l) * l ** k) / f; };
