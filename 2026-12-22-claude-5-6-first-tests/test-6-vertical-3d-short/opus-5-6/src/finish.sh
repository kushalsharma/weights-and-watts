#!/bin/bash
# finish.sh <frames_dir> <out.mp4> : captions + grade, soundtrack, 2-pass loudness, mux
set -e; cd "$(dirname "$0")"; TMP=$(mktemp -d "${TMPDIR:-/tmp}/short.XXXX")
python3 captions.py "$1" $TMP/v.mp4 & P1=$!
python3 audio.py $TMP/raw.wav
J=$(ffmpeg -hide_banner -i $TMP/raw.wav -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
g(){ echo "$J" | python3 -c "import json,sys;print(json.load(sys.stdin)['$1'])"; }
ffmpeg -y -v error -i $TMP/raw.wav -af "loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$(g input_i):measured_TP=$(g input_tp):measured_LRA=$(g input_lra):measured_thresh=$(g input_thresh):offset=$(g target_offset):linear=true,aresample=48000" -ar 48000 $TMP/a.wav
wait $P1
ffmpeg -y -v error -i $TMP/v.mp4 -i $TMP/a.wav -c:v copy -c:a aac -b:a 256k -ar 48000 -t 30 -movflags +faststart "$2"
rm -r $TMP
