#!/usr/bin/env bash
# Starts the QML that ships, on a desktop with Qt 5.15's web engine, and runs a first minute with it (native/check.js).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); home=$(mktemp -d); trap 'rm -rf "$home"' EXIT
cp -r "$here/../qml" "$here/../www" "$home/"; mkdir "$home/tests"
python3 - "$here" "$home" <<'P'
import json, sys
here, home = sys.argv[1:]
js = json.dumps(open(here + '/../../native/check.js', encoding='utf-8').read())
open(home + '/tests/Start.qml', 'w', encoding='utf-8').write(open(here + '/Start.qml', encoding='utf-8').read().replace('"@CHECK@"', js).replace('@SAVE@', home + '/saved.zip'))
P
export HOME="$home" XDG_RUNTIME_DIR="$home/run" QTWEBENGINE_DISABLE_SANDBOX=1 QT_LOGGING_RULES="qml.debug=true;js.debug=true"; mkdir -m 700 "$home/run"
log="$home/log"; timeout 180 xvfb-run -a -s "-screen 0 412x846x24" qmlscene "$home/tests/Start.qml" > "$log" 2>&1 || true
grep -E "check|page:|Error|error" "$log" || true
grep -q "check ok" "$log" || { tail -60 "$log"; exit 1; }
unzip -tq "$home/saved.zip"
