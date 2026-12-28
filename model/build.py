"""Build the forecast JSON the web board reads.

Every forecast is walk-forward: a game is predicted using only games that finished before that day.
Run:  python3 model/build.py <folder with games.csv, epl2425.json, epl2526.json>
Data: NFL games from nflverse (CC BY 4.0), Premier League from openfootball (CC0).
"""
import csv, json, math, sys
from collections import defaultdict
from datetime import date
from pathlib import Path

import numpy as np

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / "web" / "public" / "data"
R = lambda x, n=4: round(float(x), n)


def day(s):
    return date.fromisoformat(s).toordinal()


def norm_cdf(z):
    return 0.5 * (1 + math.erf(z / math.sqrt(2)))


# ---------------------------------------------------------------- shared: attack / defence ratings by ridge
def fit_points(rows, teams, asof, half_life, ridge):
    """rows: (day, home, away, home_pts, away_pts, neutral). Returns mean, home edge, attack, defence."""
    ix = {t: i for i, t in enumerate(teams)}
    n = len(teams)
    X = np.zeros((2 * len(rows), 2 * n + 2))
    y = np.zeros(2 * len(rows))
    w = np.zeros(2 * len(rows))
    for k, (d, h, a, hp, ap, neutral) in enumerate(rows):
        wt = 0.5 ** ((asof - d) / half_life)
        for j, (off, dfn, pts, home) in enumerate(((h, a, hp, 1), (a, h, ap, 0))):
            r = 2 * k + j
            X[r, 0] = 1
            X[r, 1] = 0 if neutral else (0.5 if home else -0.5)
            X[r, 2 + ix[off]] = 1
            X[r, 2 + n + ix[dfn]] = 1
            y[r], w[r] = pts, wt
    A = X.T @ (X * w[:, None])
    pen = np.full(2 * n + 2, ridge)
    pen[:2] = 1e-6
    b = np.linalg.solve(A + np.diag(pen), X.T @ (y * w))
    return b[0], b[1], dict(zip(teams, b[2:2 + n])), dict(zip(teams, b[2 + n:]))


# ---------------------------------------------------------------- NFL
def moneyline_prob(home, away):
    f = lambda m: -m / (-m + 100) if m < 0 else 100 / (m + 100)
    h, a = f(home), f(away)
    return h / (h + a)


def nfl():
    raw = [g for g in csv.DictReader(open(SRC / "games.csv")) if int(g["season"]) >= 2021]
    raw.sort(key=lambda g: (g["gameday"], g["gametime"], g["game_id"]))
    val = lambda g, k: None if g[k] in ("", "NA") else float(g[k])
    elo, season = defaultdict(lambda: 1500.0), None
    HFA, K = 40.0, 20.0
    games, done, history = [], [], defaultdict(list)
    cache = {}
    teams = sorted({t for g in raw for t in (g["home_team"], g["away_team"])})
    resid = []
    for g in raw:
        if g["season"] != season:
            for t in elo:
                elo[t] = 1500 + (elo[t] - 1500) * 0.67
            season = g["season"]
        h, a, d = g["home_team"], g["away_team"], day(g["gameday"])
        neutral = g["location"] == "Neutral"
        hs, as_ = val(g, "home_score"), val(g, "away_score")
        diff = elo[h] - elo[a] + (0 if neutral else HFA)
        p_elo = 1 / (1 + 10 ** (-diff / 400))
        row = None
        if int(season) >= 2023:
            if d not in cache:
                past = [r for r in done if r[0] < d and d - r[0] < 800]
                sd = float(np.std(resid[-600:])) if len(resid) > 100 else 13.5
                cache[d] = (*fit_points(past, teams, d, 140, 6.0), sd)
            mu, edge, off, dfn, sd = cache[d]
            e = 0 if neutral else edge / 2
            ph, pa = mu + off[h] + dfn[a] + e, mu + off[a] + dfn[h] - e
            p_pts = norm_cdf((ph - pa) / sd)
            row = dict(id=g["game_id"], season=int(season), week=int(g["week"]), date=g["gameday"],
                       time=g["gametime"], home=h, away=a, neutral=neutral,
                       p=dict(elo=[R(p_elo)], points=[R(p_pts)], blend=[R((p_elo + p_pts) / 2)]),
                       proj=[R(ph, 1), R(pa, 1)], sd=R(sd, 2))
            hm, am = val(g, "home_moneyline"), val(g, "away_moneyline")
            if hm and am:
                row["p"]["market"] = [R(moneyline_prob(hm, am))]
            games.append(row)
        if hs is None or as_ is None:
            continue
        if row:
            row["score"] = [int(hs), int(as_)]
            resid.append((hs - as_) - (ph - pa))
        done.append((d, h, a, hs, as_, neutral))
        res = 1 if hs > as_ else 0 if hs < as_ else 0.5
        mult = math.log(abs(hs - as_) + 1) * 2.2 / ((diff if res == 1 else -diff) * 0.001 + 2.2) if hs != as_ else 1
        delta = K * mult * (res - p_elo)
        elo[h] += delta
        elo[a] -= delta
        if int(season) >= 2025:
            for t in (h, a):
                history[t].append([g["gameday"], R(elo[t], 0)])
    return games, history


# ---------------------------------------------------------------- Premier League
def pois(k, lam):
    return math.exp(-lam) * lam ** k / math.factorial(k)


def three_way(lh, la, n=11):
    m = np.outer([pois(i, lh) for i in range(n)], [pois(i, la) for i in range(n)])
    m /= m.sum()
    return [float(np.tril(m, -1).sum()), float(np.trace(m)), float(np.triu(m, 1).sum())]


def short(n):
    n = n.replace(" FC", "").replace("AFC ", "").replace(" AFC", "")
    return {"Manchester United": "Man United", "Manchester City": "Man City", "Tottenham Hotspur": "Tottenham",
            "Wolverhampton Wanderers": "Wolves", "Brighton & Hove Albion": "Brighton", "Newcastle United": "Newcastle",
            "West Ham United": "West Ham", "Nottingham Forest": "Nott'm Forest", "Leeds United": "Leeds",
            "Leicester City": "Leicester", "Ipswich Town": "Ipswich"}.get(n, n)


def epl():
    raw = []
    for f, s in (("epl2425.json", 2024), ("epl2526.json", 2025)):
        for m in json.load(open(SRC / f))["matches"]:
            ft = m["score"]["ft"] if isinstance(m["score"], dict) else m["score"]
            raw.append((m["date"], m.get("time", ""), s, int(m["round"].split()[-1]), short(m["team1"]), short(m["team2"]), ft))
    raw.sort()
    teams = sorted({t for r in raw for t in r[4:6]})
    first = {t for r in raw if r[2] == 2024 for t in r[4:6]}
    elo = {t: 1500.0 if t in first else 1400.0 for t in teams}
    HFA, K = 55.0, 22.0
    games, done, history, cache = [], [], defaultdict(list), {}
    for dt, tm, s, rnd, h, a, ft in raw:
        d = day(dt)
        diff = elo[h] - elo[a] + HFA
        e = 1 / (1 + 10 ** (-diff / 400))
        draw = 0.27 * math.exp(-((diff / 400) ** 2))
        p_elo = [e - draw / 2, draw, 1 - e - draw / 2]
        if s == 2025:
            if d not in cache:
                past = [r for r in done if r[0] < d]
                cache[d] = fit_points(past, teams, d, 200, 4.0)
            mu, edge, off, dfn = cache[d]
            lh = max(0.2, mu + off[h] + dfn[a] + edge / 2)
            la = max(0.2, mu + off[a] + dfn[h] - edge / 2)
            p_pts = three_way(lh, la)
            games.append(dict(id=f"{dt}-{h}-{a}", season=2025, week=rnd, date=dt, time=tm, home=h, away=a, neutral=False,
                              p=dict(elo=[R(x) for x in p_elo], points=[R(x) for x in p_pts],
                                     blend=[R((x + y) / 2) for x, y in zip(p_elo, p_pts)]),
                              proj=[R(lh, 2), R(la, 2)], score=ft))
        res = 1 if ft[0] > ft[1] else 0 if ft[0] < ft[1] else 0.5
        delta = K * (1 + 0.5 * max(0, abs(ft[0] - ft[1]) - 1)) * (res - e)
        elo[h] += delta
        elo[a] -= delta
        done.append((d, h, a, ft[0], ft[1], False))
        if s == 2025:
            for t in (h, a):
                history[t].append([dt, R(elo[t], 0)])
    return games, history


# ---------------------------------------------------------------- record
def outcome(g):
    h, a = g["score"]
    n = len(g["p"]["elo"])
    if n == 1:
        return None if h == a else (1 if h > a else 0)
    return 0 if h > a else 1 if h == a else 2


def record(games, models):
    out = {}
    done = [g for g in games if "score" in g and outcome(g) is not None and all(m in g["p"] for m in models)]
    for m in models:
        brier = hit = 0.0
        bins = [[0, 0.0, 0.0] for _ in range(10)]
        for g in done:
            p, o = g["p"][m], outcome(g)
            vec = [p[0], 1 - p[0]] if len(p) == 1 else p
            idx = (0 if o == 1 else 1) if len(p) == 1 else o
            brier += sum((x - (i == idx)) ** 2 for i, x in enumerate(vec))
            hit += max(range(len(vec)), key=lambda i: vec[i]) == idx
            for i, x in enumerate(vec):
                b = bins[min(9, int(x * 10))]
                b[0] += 1; b[1] += x; b[2] += i == idx
        out[m] = dict(n=len(done), accuracy=R(hit / len(done)), brier=R(brier / len(done)),
                      calibration=[[b[0], R(b[1] / b[0]), R(b[2] / b[0])] for b in bins if b[0]])
    return out


def team_stats(games, season):
    acc = defaultdict(lambda: dict(w=0, d=0, l=0, pf=0, pa=0, form=[]))
    for g in games:
        if g["season"] != season or "score" not in g:
            continue
        for t, f, a in ((g["home"], *g["score"]), (g["away"], *g["score"][::-1])):
            r = "w" if f > a else "l" if f < a else "d"
            s = acc[t]
            s[r] += 1; s["pf"] += f; s["pa"] += a; s["form"].append([g["date"], f, a, g["away"] if t == g["home"] else g["home"]])
    return acc


def write(name, games, history, models, season, meta):
    seasons = [g for g in games if g["season"] == season]
    rec = record(seasons, models)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{name}.json").write_text(json.dumps(dict(**meta, asOf=date.today().isoformat(), season=season, models=models, games=seasons,
        elo=history, teams=team_stats(games, season), record=rec), separators=(",", ":")))
    print(name, {m: (r["n"], r["accuracy"], r["brier"]) for m, r in rec.items()})


if __name__ == "__main__":
    g, h = nfl()
    write("nfl", g, h, ["elo", "points", "blend", "market"], 2026,
          dict(label="NFL", outcomes=2, unit="points", source="nflverse (CC BY 4.0)"))
    done25 = record([x for x in g if x["season"] in (2024, 2025)], ["elo", "points", "blend", "market"])
    print("nfl 2024+2025", {m: (r["n"], r["accuracy"], r["brier"]) for m, r in done25.items()})
    g, h = epl()
    write("epl", g, h, ["elo", "points", "blend"], 2025,
          dict(label="Premier League", outcomes=3, unit="goals", source="openfootball (CC0)"))
