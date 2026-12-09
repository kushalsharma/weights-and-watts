#!/bin/bash
PB="node <patchbay>/scripts/pb.ts"
PROD=ep7-qwen4-z-image-eval
cd <this folder>
: > timings.log
: > runlog.txt
for title in t01-mug t02-waffles t03-forest t04-fisherman t05-hands-face t06-bakery-sign t07-book-cover t08-neon t09-balloons t10-placement t11-chess t12-guitar-hands t13-holding-cup t14-corgi t15-chameleon t16-cathedral t17-skyline t18-watercolor t19-pixel-art t20-art-deco t21-mirror t22-market t23-solar-system t24-dragonfly; do
  s=$(date +%s)
  $PB run $PROD "$title" --wait >> runlog.txt 2>&1
  rc=$?
  e=$(date +%s)
  echo "$title rc=$rc seconds=$((e-s))" >> timings.log
  echo "done: $title in $((e-s))s (rc=$rc)"
done
echo ALL_DONE
