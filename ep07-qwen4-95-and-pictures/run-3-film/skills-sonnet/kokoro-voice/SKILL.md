---
name: kokoro-voice
description: Speak a line with Kokoro-82M, 28 American and British voices with a speed setting, run on another machine's processor. Use for dialogue and voice-over.
---

# Kokoro voices

`<tools>/kokoro-say VOICE OUT.wav "TEXT" [SPEED]`

- Writes a 24 kHz mono WAV. About 4 s of work for a short line, as each call loads the model.
- VOICE is one of the 28 in `<tools>/kokoro-voices.txt`. The first letter is the accent (a American, b British), the second the voice (f woman, m man): `af_bella`, `bm_george`.
- SPEED: 1.0 is normal, 0.8 slower, 1.2 faster (0.5 to 2.0).
- Sentences are split at . ! and ? and read one after another.
