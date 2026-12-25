#!/usr/bin/env bash
# From the built program to Orrery.app, signed only for this machine ("ad hoc"), in desktop/out.
# A Mac that downloads it asks before it opens; a Developer ID and notarization are the owner's to add.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(sed -n 's/^version = "\(.*\)"/\1/p' Cargo.toml | head -1)
app=out/Orrery.app; rm -rf "$app"; mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp target/release/orrery "$app/Contents/MacOS/orrery"
cp icons/orrery.icns "$app/Contents/Resources/orrery.icns"
cp ../LICENSE ../web/fonts/LICENSES.txt "$app/Contents/Resources/"
sed "s/VERSION/$version/g" packaging/Info.plist > "$app/Contents/Info.plist"
plutil -lint "$app/Contents/Info.plist"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
ditto -c -k --keepParent "$app" "out/orrery-$version-mac-$(uname -m).zip"
