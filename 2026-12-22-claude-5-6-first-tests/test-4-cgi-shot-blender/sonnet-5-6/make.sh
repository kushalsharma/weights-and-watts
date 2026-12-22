#!/bin/sh
# Rebuild everything from code: scene -> frames -> sound -> shot.mp4
set -e
cd "$(dirname "$0")"
blender -b --factory-startup --python-exit-code 1 --python src/build.py
rm -rf frames
blender -b shot.blend --python-exit-code 1 --python src/render.py -- --out frames --frames 1-240
python3 -B src/sound.py
sh src/encode.sh
