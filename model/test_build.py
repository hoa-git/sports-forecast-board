"""Checks that the forecasts are sane and never use a result from the future.  python3 model/test_build.py <source folder>"""
import csv, sys, tempfile
from pathlib import Path
import build

games, _ = build.nfl()
league, _ = build.epl()
assert len(league) == 380
for g in games + league:
    for m, p in g["p"].items():
        total = sum(p) if len(p) == 3 else 1
        assert abs(total - 1) < 0.001 and all(0 < x < 1 for x in p), (g["id"], m, p)

# No peeking: turn every result from one day on upside down. Forecasts up to that day must not move.
cut = "2025-11-09"
src = build.SRC
with tempfile.TemporaryDirectory() as tmp:
    rows = list(csv.DictReader(open(src / "games.csv")))
    for r in rows:
        if r["gameday"] >= cut and r["home_score"] not in ("", "NA"):
            r["home_score"], r["away_score"] = r["away_score"], r["home_score"]
    with open(Path(tmp) / "games.csv", "w", newline="") as f:
        w = csv.DictWriter(f, rows[0].keys()); w.writeheader(); w.writerows(rows)
    build.SRC = Path(tmp)
    changed, _ = build.nfl()
key = lambda gs: {g["id"]: g["p"] for g in gs if g["date"] <= cut}
after = lambda gs: {g["id"]: g["p"] for g in gs if g["date"] > cut}
assert key(games) == key(changed), "a forecast used a result from the future"
assert after(games) != after(changed), "the check itself is broken: later forecasts should move"
print(f"ok: {len(games)} NFL and {len(league)} Premier League forecasts, none uses a later result")
