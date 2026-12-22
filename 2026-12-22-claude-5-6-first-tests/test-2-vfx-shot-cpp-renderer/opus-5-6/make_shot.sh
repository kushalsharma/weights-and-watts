#!/bin/bash
# Builds the renderer, renders 288 frames at 1920x1080, synthesises the sound and muxes shot.mp4.
set -e; cd "$(dirname "$0")"; mkdir -p build; make
g++ -O2 -o build/audio src/audio.cpp; ./build/audio build/audio.wav 7.77   # 7.77 s: blast front reaches the camera (printed by the renderer)
t0=$(date +%s); ./build/render --spp ${SPP:-16} --video build/video.mp4 2> build/render.log; echo "render + encode: $(( $(date +%s)-t0 )) s"
ffmpeg -y -loglevel error -i build/video.mp4 -i build/audio.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -movflags +faststart shot.mp4
