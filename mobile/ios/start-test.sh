#!/usr/bin/env bash
# Starts the built app in a simulator and runs a first minute with it (native/check.js). The app must be a debug build:
#   mobile/ios/start-test.sh path/to/App.app "iPhone 17" pictures-folder
set -euo pipefail
app=$1 device=$2 out=$3 id=com.asoc.orrery
script=$(cd "$(dirname "$0")/../.." && pwd)/native/check.js
mkdir -p "$out"
udid=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
print(next(d['udid'] for r in json.load(sys.stdin)['devices'].values() for d in r if d['name'].startswith(sys.argv[1])))" "$device")
xcrun simctl boot "$udid" || true
xcrun simctl bootstatus "$udid" -b >/dev/null
xcrun simctl install "$udid" "$app"

xcrun simctl launch "$udid" "$id"
sleep 12
xcrun simctl io "$udid" screenshot "$out/first.png"
xcrun simctl terminate "$udid" "$id"

SIMCTL_CHILD_ORRERY_CHECK=$script xcrun simctl launch --console-pty "$udid" "$id" > "$out/console.txt" 2>&1 &
for _ in $(seq 1 60); do
  sleep 3
  grep -q '^check \(ok\|FAILED\)' "$out/console.txt" && break
done
xcrun simctl io "$udid" screenshot "$out/after.png"
xcrun simctl terminate "$udid" "$id" || true
grep '^check' "$out/console.txt" || { tail -60 "$out/console.txt"; echo "the page never finished its check"; exit 1; }
tr -d '\r' < "$out/console.txt" | grep -qx 'check ok'
