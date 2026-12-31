#!/usr/bin/env bash
# 見本を 1 つのフォルダに作る: ./build.sh <出力先>
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../../../.." && pwd)"; out="$1"
[ -f "$here/mock.ts" ] && [ -d "$root/web/town" ]
mkdir -p "$out/town"
"$root/node_modules/.bin/esbuild" "$here/mock.ts" --bundle --format=iife --target=es2022 --charset=utf8 --outfile="$out/mock.js" --log-level=warning
sed 's#url(/town/#url(town/#g' "$root/web/style.css" > "$out/style.css"
cp "$here/index.html" "$here/mock.css" "$out/"
cp "$root"/web/town/{pair,room,plots,people,items}.webp "$out/town/"
