#!/usr/bin/env bash
# Ad-hoc-Signatur für die Mac-Builds und neues Packen der ZIPs.
# Ohne Signatur meldet macOS auf Apple Silicon „App ist beschädigt“.
# Unter Linux: rcodesign (https://github.com/indygreg/apple-platform-rs) und zip im PATH.
# Unter macOS (GitHub Actions): das eingebaute codesign.
set -euo pipefail
cd "$(dirname "$0")/../dist"
VERSION=$(node -p "require('../package.json').version")
for pair in "mac-arm64:arm64" "mac:x64"; do
  dir=${pair%%:*}; arch=${pair##*:}
  [ -d "$dir/Pic2Laser.app" ] || continue
  if [ "$(uname)" = Darwin ]; then
    codesign --force --deep --sign - "$dir/Pic2Laser.app"
    codesign --verify --deep --strict "$dir/Pic2Laser.app"
  else
    rcodesign sign "$dir/Pic2Laser.app"
  fi
  out="Pic2Laser-$VERSION-mac-$arch.zip"
  rm -f "$out" "$out.blockmap"
  (cd "$dir" && zip -qry -9 "../$out" Pic2Laser.app)
  echo "fertig: dist/$out"
done
