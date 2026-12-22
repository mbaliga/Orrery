#!/usr/bin/env bash
# From the built program to a .deb and a .tar.gz, in desktop/out. Run from anywhere after `cargo build --release`.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(sed -n 's/^version = "\(.*\)"/\1/p' Cargo.toml | head -1)
arch=$(dpkg --print-architecture)
root=$(mktemp -d); trap 'rm -rf "$root"' EXIT
install -Dm755 target/release/orrery "$root/usr/bin/orrery"
install -Dm644 packaging/com.asoc.orrery.desktop "$root/usr/share/applications/com.asoc.orrery.desktop"
install -Dm644 packaging/com.asoc.orrery.metainfo.xml "$root/usr/share/metainfo/com.asoc.orrery.metainfo.xml"
install -Dm644 icons/orrery.png "$root/usr/share/icons/hicolor/256x256/apps/com.asoc.orrery.png"
install -Dm644 ../LICENSE "$root/usr/share/doc/orrery/copyright"
install -Dm644 ../web/fonts/LICENSES.txt "$root/usr/share/doc/orrery/fonts.txt"
mkdir -p out
tar -C "$root/usr" --owner=0 --group=0 -czf "out/orrery-$version-linux-$arch.tar.gz" .
mkdir "$root/DEBIAN"
cat > "$root/DEBIAN/control" <<C
Package: orrery
Version: $version
Section: utils
Priority: optional
Architecture: $arch
Depends: libwebkit2gtk-4.1-0, libgtk-3-0t64 | libgtk-3-0, libdbus-1-3, xdg-utils
Recommends: gnome-keyring | kwalletmanager
Maintainer: A System of Cells <noreply@github.com>
Homepage: https://github.com/mbaliga/Orrery
Description: Your tasks, notes and dates on one page
 Orrery shows what you mean to do as a board, a day, a year and a long view.
 It starts empty, works without an account and keeps everything on this
 computer, or in a git repository you own if you connect one.
C
dpkg-deb --root-owner-group --build "$root" "out/orrery_${version}_$arch.deb"
