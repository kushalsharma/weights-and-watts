#!/bin/sh
# Builds everything, renders 288 frames on the GPU, synthesises the sound, writes shot.mp4.
# Options (environment): SPP samples per pixel, FRAMES frame directory.
set -e
cd "$(dirname "$0")"
make -s
FRAMES=${FRAMES:-build/frames}
mkdir -p "$FRAMES"
rm -f "$FRAMES"/f*.ppm
./build/render --out "$FRAMES" --spp "${SPP:-12}"
./build/audio build/audio.wav
ffmpeg -y -loglevel error -framerate 24 -i "$FRAMES/f%04d.ppm" -i build/audio.wav \
  -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" \
  -c:v libx264 -preset slow -crf 17 -tune grain \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -c:a aac -b:a 256k -shortest -movflags +faststart shot.mp4
ls -l shot.mp4
