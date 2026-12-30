#!/usr/bin/env bash
# Fetches the libraries and the hand model, unless they are already there.
set -euo pipefail
cd "$(dirname "$0")"

MODEL=models/hand_landmarker.task
MODEL_URL=https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
MODEL_SHA=fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1

[ -d node_modules ] || npm ci --ignore-scripts --no-audit --no-fund

if [ ! -f "$MODEL" ]; then
  mkdir -p models
  curl -fL --progress-bar -o "$MODEL.part" "$MODEL_URL"
  echo "$MODEL_SHA  $MODEL.part" | shasum -a 256 -c -
  mv "$MODEL.part" "$MODEL"
fi
