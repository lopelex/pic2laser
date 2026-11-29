#!/usr/bin/env bash
# Prüft, ob electron-builder alle Module ins Paket gepackt hat (etwa 108–115).
# Mit verlinktem node_modules waren es einmal nur 7: dann fehlen KI und Vektorisierung.
# Aufruf: build/check-asar.sh <app.asar> [Mindestzahl]
set -euo pipefail
asar=$1; min=${2:-100}
n=$(npx --no-install asar list "$asar" | tr -d '\r' | grep -cE '^[/\\]node_modules[/\\].*[/\\]package\.json$' || true)
echo "$asar: $n Module"
[ "$n" -ge "$min" ] || { echo "Abbruch: nur $n Module in $asar (erwartet mindestens $min)" >&2; exit 1; }
