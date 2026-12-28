# Forecast board

Live demo: https://hoa-git.github.io/sports-forecast-board/

Model predictions as interactive charts. Python writes one JSON file per league; a React and TypeScript page draws it with Apache ECharts.

* **Two sports, two layouts.** NFL games show a margin curve. Premier League matches have three outcomes, so they show a grid of exact scores.
* **Models side by side.** Elo, a points model, their blend and (NFL) the betting market, with accuracy, Brier score and calibration for each.
* **No peeking.** Every forecast uses only games played before that day. `model/test_build.py` flips later results and checks that earlier forecasts do not move.
* **One command to refresh.** `./update.sh` downloads new results, runs the checks and the models, and rebuilds the page. Put it on any scheduler.

Run it: `pip install numpy && ./update.sh`, then `cd web && npx vite preview`

The models are simple on purpose. They are here to feed the charts, not as betting advice. On the 2026 NFL season so far, the betting market beats all of them.

Data: NFL schedules and scores from [nflverse](https://github.com/nflverse/nflverse-data) (CC BY 4.0), Premier League from [openfootball](https://github.com/openfootball/football.json) (CC0). Not affiliated with any league or team. Code: MIT.
