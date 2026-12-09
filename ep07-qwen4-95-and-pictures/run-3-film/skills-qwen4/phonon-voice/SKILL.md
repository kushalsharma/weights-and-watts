---
name: phonon-voice
description: Speak a line with Phonon, 102 named voices with character descriptions, run on the box's processor. Use for voice-over and dialogue.
---

# Phonon voices

`<tools>/phonon-say VOICE OUT.wav "TEXT"`

- Writes a 24 kHz mono WAV and prints its length. About 0.5 s of work per line.
- VOICE is a name from `<tools>/phonon-voices.txt`: one voice per line, its name, then how it sounds (age, accent, character). Read that file to cast each part.
- One line or a few sentences per call. Punctuation shapes the delivery: a comma is a short pause, "..." a longer one, "!" and "?" change the tone.
- Write numbers and initials as they should be said.
- There is no speed or emotion setting: choose the voice whose description fits, and write the line the way it should sound.
