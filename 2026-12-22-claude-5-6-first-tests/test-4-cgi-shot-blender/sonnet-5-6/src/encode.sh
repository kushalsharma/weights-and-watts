#!/bin/sh
# frames/ + soundtrack.wav -> shot.mp4 (H.264, BT.709, light film grain, AAC).
set -e
cd "$(dirname "$0")/.."
ffmpeg -y -loglevel error -framerate 24 -start_number 1 -i frames/f%04d.png -i soundtrack.wav \
  -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,noise=c0s=3:c0f=t+u" \
  -c:v libx264 -preset slow -crf 17 -profile:v high \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 -color_range tv \
  -c:a aac -b:a 192k -t 10 -movflags +faststart shot.mp4
