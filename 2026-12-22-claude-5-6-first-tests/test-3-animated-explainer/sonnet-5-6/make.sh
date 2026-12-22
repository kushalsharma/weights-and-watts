#!/usr/bin/env bash
# Rebuilds explainer.mp4 from src/ (3D frames, then soundtrack, then video).
set -e
cd "$(dirname "$0")"
for shot in hero explode end; do
  blender -b --factory-startup -P src/headphones.py -- "$shot" "build/3d/$shot"
done
python3 src/audio.py
node src/render.mjs
