#!/usr/bin/env bash
# Builds the page (public, its fonts inside it) and puts what the click carries beside the QML.
set -euo pipefail
cd "$(dirname "$0")"
(cd ../web && ORRERY_PUBLIC=1 ORRERY_FONTS="${ORRERY_FONTS:-required}" python3 build.py)
mkdir -p www
cp ../web/dist/index.html www/index.html
cp ../web/VERSION VERSION
cp ../LICENSE LICENSE
cp ../web/fonts/LICENSES.txt fonts.txt
