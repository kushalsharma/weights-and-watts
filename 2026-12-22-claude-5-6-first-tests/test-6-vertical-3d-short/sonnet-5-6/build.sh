#!/bin/sh
# Rebuild short.mp4 from source. Frames already rendered are kept; `rm -rf build` for a clean run.
set -e
cd "$(dirname "$0")"
mkdir -p build/frames build/comp

# two Blender processes, alternating frames
blender -b --factory-startup -P src/render.py -- build/frames 0-899:2 resume > build/render_a.log 2>&1 &
A=$!
blender -b --factory-startup -P src/render.py -- build/frames 1-899:2 resume > build/render_b.log 2>&1 &
B=$!
wait $A
wait $B
test "$(ls build/frames/f*.png | wc -l)" -eq 900

python3 src/overlay.py build/frames build/comp
python3 src/audio.py build/audio.wav

ffmpeg -y -loglevel error -framerate 30 -i build/comp/c%04d.png -i build/audio.wav \
  -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" \
  -af "volume=-0.8dB,aresample=192000,alimiter=limit=0.76:attack=2:release=60:level=disabled,aresample=48000" \
  -c:v libx264 -preset slow -crf 18 -profile:v high -g 30 \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -c:a aac -b:a 192k -movflags +faststart -t 30 short.mp4
echo "wrote short.mp4"
