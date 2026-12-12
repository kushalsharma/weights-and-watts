#!/bin/bash
# Makes the three test files the video checks use, in the size, rate and length of ours:
# redblue.mp4 (640x360, 24 fps, 2 s red then 2 s blue), digits.mp4 (640x360, 24 fps, 1 to 5, one a second)
# and quadrants.png (640x480: red, green, blue, yellow). digits.mp4 needs an ffmpeg built with drawtext.
set -e
D=${1:-$HOME/strata-video/clips}; mkdir -p "$D"; cd "$D"
ffmpeg -loglevel error -y -f lavfi -i "color=c=red:s=640x360:d=2:r=24" -f lavfi -i "color=c=blue:s=640x360:d=2:r=24" \
  -filter_complex "[0][1]concat=n=2:v=1,format=yuv420p[v]" -map "[v]" redblue.mp4
ffmpeg -loglevel error -y -f lavfi -i "color=c=white:s=640x360:d=5:r=24" \
  -vf "drawtext=text='%{eif\:floor(t)+1\:d}':fontsize=240:fontcolor=black:x=(w-tw)/2:y=(h-th)/2,format=yuv420p" digits.mp4
ffmpeg -loglevel error -y -f lavfi -i "color=c=red:s=320x240" -f lavfi -i "color=c=lime:s=320x240" -f lavfi -i "color=c=blue:s=320x240" \
  -f lavfi -i "color=c=yellow:s=320x240" -filter_complex "[0][1]hstack[t];[2][3]hstack[b];[t][b]vstack" -frames:v 1 quadrants.png
ls -la redblue.mp4 digits.mp4 quadrants.png
