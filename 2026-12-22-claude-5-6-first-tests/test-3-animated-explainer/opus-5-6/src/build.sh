#!/bin/bash
# titles + picture in parallel chunks, then one final encode with sound
set -e; S=/tmp/claude-1000/s/423651580082/scratchpad; PY=$S/venv/bin/python; cd "$(dirname "$0")"; mkdir -p $S/ch; rm -f $S/ch/*
W=8; ST=$((1800/W)); P=()
for i in $(seq 0 $((W-1))); do $PY comp.py chunk $((i*ST)) $(((i+1)*ST)) $S/ch/$i.mkv 2>/dev/null & P+=($!); done
$PY audio.py $S/mix.wav 2.2 > $S/log/audio.log & P+=($!)
for p in "${P[@]}"; do wait $p; done
for i in $(seq 0 $((W-1))); do echo "file '$S/ch/$i.mkv'"; done > $S/ch/list.txt
ffmpeg -y -loglevel error -f concat -safe 0 -i $S/ch/list.txt -i $S/mix.wav -map 0:v -map 1:a -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -preset medium -crf 15 -profile:v high -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 320k -ac 2 -ar 48000 -t 60 -movflags +faststart -metadata title="How noise-cancelling headphones work" ${1:-../explainer.mp4}
