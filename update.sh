#!/bin/sh
# Get the newest results, check the forecasts, rebuild the page into web/dist.
set -eu
cd "$(dirname "$0")"
./model/fetch.sh source
python3 model/test_build.py source
python3 model/build.py source
cd web && npm ci --no-fund --no-audit && npm run build
