#!/bin/sh
# Download the public source files into the folder given as $1.
set -eu
mkdir -p "$1"
curl -fsSL --retry 3 -o "$1/games.csv" https://github.com/nflverse/nflverse-data/releases/download/schedules/games.csv
curl -fsSL --retry 3 -o "$1/epl2425.json" https://raw.githubusercontent.com/openfootball/football.json/master/2024-25/en.1.json
curl -fsSL --retry 3 -o "$1/epl2526.json" https://raw.githubusercontent.com/openfootball/football.json/master/2025-26/en.1.json
