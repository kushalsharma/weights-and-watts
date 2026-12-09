#!/bin/bash
# Processed voices + synthesized sound-design cues for "Infected: The Hands".
set -e
cd "$(dirname "$0")/audio"
mkdir -p proc

# --- voices -------------------------------------------------------------
# Megaphone, beat 1: through the air, beyond the fence.
ffmpeg -y -v error -i megaphone_dry.wav -af "highpass=f=550,lowpass=f=3400,aecho=0.7:0.5:25:0.25,volume=1.1" proc/mg1.wav
# Megaphone, ending: the processed file, full range, close, dry, driven.
ffmpeg -y -v error -i megaphone_dry.wav -af "volume=2.2,asoftclip=type=tanh:threshold=0.8,aecho=0.8:0.6:12:0.3,volume=1.8" proc/mg2.wav
# Maya's scream: pitch up, strain, yard space, cut dead mid-breath at 0.95 s.
ffmpeg -y -v error -i maya_scream_raw.wav -af "asetrate=32400,aresample=24000,atempo=0.7407,highpass=f=280,tremolo=f=11:d=0.55,aecho=0.8:0.7:35:0.35,afade=t=out:st=0.75:d=0.2,volume=2.4" proc/scream.wav
ffmpeg -y -v error -i leo_dont.wav -af "volume=1.3" proc/leo.wav
ffmpeg -y -v error -i maya_line.wav -af "volume=1.15,atrim=0:2.0,asetpts=PTS-STARTPTS" proc/maya.wav
ffmpeg -y -v error -i cut_miles.wav -af "volume=1.4" proc/cut.wav
ffmpeg -y -v error -i director_reset_miles.wav -af "volume=1.2,atrim=0:2.0,asetpts=PTS-STARTPTS" proc/reset.wav

# --- beds and textures ---------------------------------------------------
# Distant traffic, world bed: present 0-9, drained by 11; returns 38-50.
ffmpeg -y -v error -f lavfi -i "anoisesrc=color=pink:d=12:amplitude=0.5:r=24000" -af "lowpass=f=420,volume=0.10,afade=t=out:st=9:d=2" proc/bedA.wav
ffmpeg -y -v error -f lavfi -i "anoisesrc=color=pink:d=12:amplitude=0.5:r=24000" -af "lowpass=f=420,volume=0.10,afade=t=in:st=0:d=2,afade=t=out:st=10:d=2" proc/bedB.wav
# Set room tone + generator hum, 23-38.
ffmpeg -y -v error -f lavfi -i "anoisesrc=color=brown:d=15:amplitude=0.35:r=24000" -f lavfi -i "sine=f=118:d=15:sample_rate=24000" -filter_complex "[0:a]lowpass=f=260,volume=0.5[a];[1:a]volume=0.03[b];[a][b]amix=inputs=2:normalize=0,afade=t=in:st=0:d=0.8,afade=t=out:st=13.5:d=1.5,volume=0.6" proc/room.wav
# Swing creak: low groan with pitch waver, decaying every 2.6 s.
ffmpeg -y -v error -f lavfi -i "aevalsrc='(0.5*sin(2*PI*(120+45*sin(2*PI*0.9*t))*t)+0.2*sin(2*PI*(247+90*sin(2*PI*0.63*t))*t))*exp(-1.6*mod(t,2.6))':d=12:sample_rate=24000" -af "lowpass=f=900,volume=0.35" proc/creak.wav
# Watch tick: two-partial click once a second.
ffmpeg -y -v error -f lavfi -i "aevalsrc='exp(-70*mod(t,1))*sin(2*PI*2600*t)+0.4*exp(-90*mod(t,1))*sin(2*PI*5300*t)':d=13:sample_rate=24000" -af "atrim=0:9.5,asetpts=PTS-STARTPTS,volume=0.09" proc/tickA.wav
ffmpeg -y -v error -f lavfi -i "aevalsrc='exp(-70*mod(t,1))*sin(2*PI*2600*t)+0.4*exp(-90*mod(t,1))*sin(2*PI*5300*t)':d=13:sample_rate=24000" -af "afade=t=out:st=11.6:d=0.5,volume=0.14" proc/tickB.wav
# The three-note motif, under the vein reveal 7-17.5.
ffmpeg -y -v error -f lavfi -i "aevalsrc='sin(2*PI*110*t)*min(max((t-7)/0.8,0),1)*min(max((9.5-t)/0.5,0),1)+sin(2*PI*103.83*t)*min(max((t-9.5)/0.8,0),1)*min(max((12.5-t)/0.5,0),1)+sin(2*PI*98*t)*min(max((t-12.5)/0.8,0),1)*min(max((17.5-t)/1.0,0),1)':d=20:sample_rate=24000" -af "volume=0.16" proc/motif.wav
# String dissonance swell 18-21.5, cut dead at the top.
ffmpeg -y -v error -f lavfi -i "aevalsrc='(sin(2*PI*220*t)+sin(2*PI*233.08*t)+sin(2*PI*311.13*t))*(0.75+0.25*sin(2*PI*7*t))*min(max((t-18)/3.0,0),1)*min(max((21.5-t)/0.04,0),1)':d=22:sample_rate=24000" -af "volume=0.10" proc/dis.wav
# Light-relay clicks, four in a row.
ffmpeg -y -v error -f lavfi -i "aevalsrc='exp(-90*mod(t,0.3))*sin(2*PI*1900*t)+0.4*exp(-60*mod(t,0.3))*random(0)':d=1.2:sample_rate=24000" -af "volume=0.5" proc/click.wav
# Sub-bass pulse for the palm.
ffmpeg -y -v error -f lavfi -i "aevalsrc='sin(2*PI*45*t)*min(max(t/0.12,0),1)*exp(-2.2*t)':d=1.0:sample_rate=24000" -af "volume=0.6" proc/pulse.wav
# The wet micro-sound under the thumb wipe.
ffmpeg -y -v error -f lavfi -i "anoisesrc=d=0.2:amplitude=0.6:r=24000" -af "bandpass=f=950:width_type=h:w=350,afade=t=in:st=0:d=0.01,afade=t=out:st=0.08:d=0.1,volume=0.3" proc/wet.wav
# One struck note into the title card.
ffmpeg -y -v error -f lavfi -i "aevalsrc='(sin(2*PI*220*t)+0.45*sin(2*PI*440*t)+0.22*sin(2*PI*660*t)+0.1*sin(2*PI*880*t))*exp(-1.6*t)':d=3.2:sample_rate=24000" -af "afade=t=out:st=2.6:d=0.6,volume=0.22" proc/piano.wav

ls proc/ | wc -l
echo "=== AUDIO CUES DONE"