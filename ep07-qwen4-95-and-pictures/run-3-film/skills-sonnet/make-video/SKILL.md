---
name: make-video
description: Build a video from still pictures and sound files with ffmpeg on this Mac, and put the finished film into Patchbay.
---

# Make a video with ffmpeg

`ffmpeg` and `ffprobe` (version 9) are installed on this Mac. There is no video or music model: motion comes from moving the camera over still pictures, cutting between them and timing them to the sound.

- Length of a file: `ffprobe -v error -show_entries format=duration -of csv=p=0 FILE`
- A still as a moving shot: `zoompan`, `scale` and `crop` with expressions over time, `fade` in and out, `xfade` between shots. Scale pictures up first (for example to 4x) so a slow push-in doesn't jitter.
- Sound: place lines with `adelay` and mix them with `amix` (with `normalize=0`); `volume`, `afade`, `aecho`, `highpass`/`lowpass`, `atempo`. `anoisesrc`, `sine` and `aevalsrc` make simple sounds (hum, noise, a tone, a pulse).
- Finish as H.264 with AAC sound, 1920 x 1080 or 1280 x 720, 24 fps: `-c:v libx264 -pix_fmt yuv420p -crf 18 -c:a aac -b:a 192k`.
- Check the result: its length with ffprobe, a few frames with `ffmpeg -ss T -i FILE -frames:v 1 frame.png` opened with read_file, and the words with the transcribe skill.

## Put the film in Patchbay

```
node <patchbay>/scripts/pb.ts add ep7-sonnet-infected-film "TITLE" type=video
node <patchbay>/scripts/pb.ts takes ep7-sonnet-infected-film "TITLE" FILE.mp4
```
