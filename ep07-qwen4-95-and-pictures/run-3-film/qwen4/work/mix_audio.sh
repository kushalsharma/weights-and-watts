#!/bin/bash
# Final sound mix for "Infected: The Hands" — 52.5 s timeline, placed per the shooting script.
set -e
cd "$(dirname "$0")/audio"

ffmpeg -y -v error \
 -i proc/bedA.wav -i proc/creak.wav -i proc/creak.wav -i proc/tickA.wav -i proc/tickB.wav \
 -i proc/motif.wav -i proc/dis.wav -i proc/room.wav -i proc/bedB.wav \
 -i proc/click.wav -i proc/click.wav -i proc/pulse.wav -i proc/pulse.wav -i proc/wet.wav \
 -i proc/mg1.wav -i proc/leo.wav -i proc/scream.wav -i proc/cut.wav -i proc/maya.wav \
 -i proc/reset.wav -i proc/mg2.wav -i proc/piano.wav \
 -filter_complex "\
[0:a]adelay=0[a0];\
[1:a]adelay=0[a1];\
[2:a]adelay=38000[a2];\
[3:a]adelay=0[a3];\
[4:a]adelay=38000[a4];\
[5:a]adelay=0[a5];\
[6:a]adelay=0[a6];\
[7:a]adelay=23000[a7];\
[8:a]adelay=38000[a8];\
[9:a]adelay=21500[a9];\
[10:a]adelay=35000[a10];\
[11:a]adelay=44000[a11];\
[12:a]adelay=47000[a12];\
[13:a]adelay=46800[a13];\
[14:a]adelay=4000[a14];\
[15:a]adelay=19600[a15];\
[16:a]adelay=20500[a16];\
[17:a]adelay=21500[a17];\
[18:a]adelay=26500[a18];\
[19:a]adelay=34200[a19];\
[20:a]adelay=48500[a20];\
[21:a]adelay=49900[a21];\
[a0][a1][a2][a3][a4][a5][a6][a7][a8][a9][a10][a11][a12][a13][a14][a15][a16][a17][a18][a19][a20][a21]amix=inputs=22:normalize=0:duration=longest,volume=1.5,alimiter=limit=0.94:level=false,pan=stereo|c0=c0|c1=c0[mix]" \
 -map "[mix]" -t 52.5 -c:a pcm_s16le mix.wav

ffprobe -v error -show_entries format=duration -of csv=p=0 mix.wav
ffmpeg -v info -i mix.wav -af volumedetect -f null - 2>&1 | grep -E "max_volume|mean_volume"
echo "=== MIX DONE"