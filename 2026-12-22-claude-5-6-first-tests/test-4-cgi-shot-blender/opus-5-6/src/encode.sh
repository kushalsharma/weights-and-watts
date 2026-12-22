#!/bin/bash
# encode.sh FRAMEDIR AUDIO OUT : fine film grain (hides banding in the haze) + H.264 + AAC
ffmpeg -v error -y -framerate 24 -start_number ${4:-1} -i "$1/f_%04d.png" -i "$2" -vf "noise=c0s=4:c0f=t,format=yuv420p" -c:v libx264 -preset slow -crf 15 -profile:v high -colorspace bt709 -color_primaries bt709 -color_trc bt709 -x264-params "aq-mode=3" -c:a aac -b:a 224k -frames:v ${5:-240} -t 10 -movflags +faststart "$3"
