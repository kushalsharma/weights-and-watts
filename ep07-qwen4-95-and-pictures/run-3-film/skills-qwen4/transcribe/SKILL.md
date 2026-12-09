---
name: transcribe
description: Transcribe speech in an audio or video file with Whisper small, with the start and end time of every word. Use to check what a voice line says and to time cuts to the words.
---

# Transcribe

`<tools>/transcribe FILE`

- FILE is any audio or video file ffmpeg can read. Runs Whisper small (faster-whisper) on the box's processor, English.
- Prints JSON: `seconds`, then `segments`, each with `start`, `end`, `text` and `words` as `[word, start, end]` in seconds.
- Use it to check a spoken line came out right, and to find exactly when each word lands, so pictures and sounds can be cut to it.
