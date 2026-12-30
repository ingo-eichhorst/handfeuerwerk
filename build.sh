#!/usr/bin/env bash
# Collects everything a web server needs in dist/ (about 32 MB instead of all of node_modules).
set -euo pipefail
cd "$(dirname "$0")"
./setup.sh

MP=node_modules/@mediapipe/tasks-vision
FONT=node_modules/@fontsource/im-fell-double-pica
rm -rf dist
mkdir -p dist/$MP/wasm dist/$FONT/files

cp -R index.html style.css src voice sounds models LICENSE THIRD_PARTY.md dist/
cp htaccess dist/.htaccess
cp $MP/vision_bundle.mjs $MP/LICENSE $MP/NOTICE dist/$MP/
cp $MP/wasm/vision_wasm_module_internal.{js,wasm} dist/$MP/wasm/
cp $FONT/latin-400.css $FONT/latin-400-italic.css $FONT/LICENSE dist/$FONT/
cp $FONT/files/im-fell-double-pica-latin-400-{normal,italic}.woff2 dist/$FONT/files/
du -sh dist
