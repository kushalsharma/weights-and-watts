#!/bin/bash
# Render each beat as a moving shot from a still, per anime-script.md's shooting script.
set -e
cd "$(dirname "$0")"
mkdir -p shots clips

T=takes
# --- selected takes -> shots/shNN.png -------------------------------------
cp "$T/mxd7btly-sh01-take-1.png" shots/sh01.png
cp "$T/mxd7cdc5-sh02-take-1.png" shots/sh02.png
cp "$T/mxd7d6vn-sh03-take-1.png"  shots/sh03.png
cp "$T/mxd7e0w5-sh04-take-1.png"  shots/sh04.png
cp "$T/mxd7eo92-sh05-take-1.png"  shots/sh05.png
cp "$T/mxd7gjef-sh06-take-2.png"  shots/sh06.png
cp "$T/mxd7h6t2-sh07-take-1.png"  shots/sh07.png
cp "$T/mxd7hu61-sh08-take-1.png"  shots/sh08.png
cp "$T/mxd7ihi8-sh09-take-1.png"  shots/sh09.png
cp "$T/mxd7ln1e-sh11-take-2.png"  shots/sh11.png
cp "<patchbay>/data/productions/ep7-qwen4-infected-film/files/n_85ybom4j25/mxd88ymu-sh14b-take-2.png" shots/sh14.png
cp "$T/mxd7pnx9-sh15-take-1.png"  shots/sh15.png
cp "$T/mxd7q6n0-sh16-take-1.png"  shots/sh16.png
cp "$T/mxd7spwi-sh18-take-2.png"  shots/sh18.png
cp "$T/mxd7tepq-sh19-take-1.png"  shots/sh19.png
cp "$T/mxd7u2bd-sh20-take-1.png"  shots/sh20.png
# reshoots, chosen after review:
cp "<patchbay>/data/productions/ep7-qwen4-infected-film/files/n_1yliz5xuvd/mxd841ah-sh10b-take-1.png" shots/sh10.png
cp "<patchbay>/data/productions/ep7-qwen4-infected-film/files/n_4lth3kp03j/mxd8587b-sh12b-take-1.png" shots/sh12.png
cp "<patchbay>/data/productions/ep7-qwen4-infected-film/files/n_5n2blw9a3g/mxd86fqf-sh13b-take-2.png" shots/sh13.png
cp "<patchbay>/data/productions/ep7-qwen4-infected-film/files/n_6hdhlvkrr7/mxd879v3-sh17b-take-2.png" shots/sh17.png
cp "<patchbay>/data/productions/ep7-qwen4-infected-film/files/n_bn3f7uqwg8/mxd8cbuy-sh21c-take-1.png" shots/sh21.png
for s in 10 12 13 14 17 21; do
  if [ ! -f "shots/sh$s.png" ]; then echo "MISSING shots/sh$s.png"; fi
done

# --- render one moving shot ------------------------------------------------
# render NAME SRC FRAMES Z0 Z1 CX CY XEXPR YEXPR [extra_vf]
render() {
  local name=$1 src=$2 fr=$3 z0=$4 z1=$5 cx=$6 cy=$7 xe=$8 ye=$9 extra=${10}
  local x="($cx)*iw-(iw/zoom)/2" y="($cy)*ih-(ih/zoom)/2"
  if [ -n "$xe" ]; then x=$xe; fi
  if [ -n "$ye" ]; then y=$ye; fi
  ffmpeg -y -v error -i "shots/$src.png" -vf "\
scale=5376:3072:flags=lanczos,zoompan=z='$z0+($z1-$z0)*on/$fr':x='$x':y='$y':d=$fr:s=1920x1080:fps=24${extra},format=yuv420p" \
  -frames:v $fr -c:v libx264 -crf 18 -preset medium -an "clips/$name.mp4"
  echo "clip $name"
}

render c01 sh01  36 1.00 1.08 0.50 0.50 "" "" ",fade=t=in:st=0:d=0.8"
render c02 sh02  60 1.12 1.00 0.50 0.50 ""
render c03 sh03  36 1.00 1.10 0.50 0.50 ""
render c04 sh04  36 1.00 1.04 0.50 0.50 ""
render c05 sh05  48 1.00 1.12 0.50 0.50 ""
render c06 sh06  60 1.10 1.18 0.45 0.50 "(iw/2-(iw/zoom)/2)+50*sin(on/9)" "(ih/2-(ih/zoom)/2)+30*cos(on/11)" ""
render c07 sh07  48 1.00 1.05 0.50 0.50 ""
render c08 sh08  48 1.10 1.00 0.50 0.50 ""
render c09 sh09  60 1.00 1.10 0.55 0.45 ""
render c10 sh10  36 1.00 1.25 0.55 0.45 ""
render c11 sh11  24 1.35 1.50 0.50 0.42 ""
render c12 sh12  24 1.15 1.26 0.52 0.40 "(iw/2-(iw/zoom)/2)+22*sin(on*2.3)" "(ih/2-(ih/zoom)/2)+16*cos(on*3.1)" ""
render c13 sh13  36 1.00 1.06 0.50 0.50 ""
render c14a sh14 72 1.00 1.06 0.50 0.50 ""
render c14b sh14 72 1.28 1.32 0.50 0.42 ""
render c15 sh15  60 1.00 1.06 0.50 0.50 ""
render c14c sh14 84 1.20 1.06 0.50 0.50 ""
render c16 sh16  72 1.00 1.08 0.50 0.50 "" "" ",eq=brightness='if(gt(t,1.6),-0.10,0)':eval=frame"
render c17 sh17  48 1.08 1.00 0.50 0.50 ""
render c18 sh18  36 1.30 1.42 0.55 0.45 ""
render c19 sh19  36 1.00 1.10 0.50 0.55 ""
render c20 sh20  72 1.00 1.08 0.50 0.50 ""
render c21 sh21  89 1.00 1.14 0.50 0.50 ""

# --- black hold and title card ---------------------------------------------
ffmpeg -y -v error -f lavfi -i "color=c=black:s=1920x1080:r=24:d=0.3" -frames:v 7 -c:v libx264 -crf 18 -preset medium -an clips/c22black.mp4
# this ffmpeg build has no drawtext, and ImageMagick has no ghostscript here,
# so the card is rasterized with AppKit (swift) and faded with ffmpeg
swift shots/title.swift
ffmpeg -y -v error -loop 1 -framerate 24 -t 2.5 -i shots/title.png -vf "fade=t=in:st=0.3:d=0.5,fade=t=out:st=2.0:d=0.5,format=yuv420p" -frames:v 60 -c:v libx264 -crf 18 -preset medium -an clips/c23title.mp4
echo "clip c22black, c23title"

# --- concat list -------------------------------------------------------------
# concat resolves paths relative to the list file's own directory (clips/), so entries are bare names
{ for c in c01 c02 c03 c04 c05 c06 c07 c08 c09 c10 c11 c12 c13 c14a c14b c15 c14c c16 c17 c18 c19 c20 c21 c22black c23title; do echo "file '$c.mp4'"; done; } > clips/list.txt
ffmpeg -y -v error -f concat -safe 0 -i clips/list.txt -i audio/mix.wav -c:v copy -c:a aac -b:a 192k -shortest ../film.mp4
ffprobe -v error -show_entries format=duration -of csv=p=0 ../film.mp4
echo "=== FILM ASSEMBLED"