# Making of "Infected: the hands"

## What I made
`film.mp4`: 50.0 s, 1,200 frames at 24 fps, 1920×1080 with a 2.39:1 picture, H.264 and AAC. It follows the 19-shot plan in `anime-script.md` and cuts to black on the final /d/. It is in Patchbay, production `ep7-sonnet-infected-film`, step "Infected, the hands - film".

## Pictures
- Z-Image Turbo (int8) on the box, 1344×768, seed 7, three takes per prompt. 34 prompts, about 100 pictures.
- The model takes words only, so it never saw the character sheets. I repeated one fixed description of Leo and one of Maya in the prompts, and picked takes by eye.
- The sheets override the script's costumes: Leo wears a black tee and jeans, and Maya the red polka-dot dress. The dress does the job the script gave a yellow jacket.
- Faces, hands and the two-shot needed second passes. The first faces came out as crouching figures, Maya climbed the fence instead of hitting it, and the thumb came out as a pointing finger.

## Motion
There is no video model, so `work/render.py` draws every frame in Python:
- camera moves, local warps (grip, finger slip, dabs, steps), rack focus, whip blur and impact frames;
- lip movement on Maya's line, driven by the loudness of her voice;
- the lights going on and off, done by regrading the same picture;
- drawn by hand: the watch's second hand, the sponge's black smear, the wrist makeup, the growing blue line, and a keyed-out thumb that wipes across it.

## Voices

| Part | Voice and settings | Why |
|---|---|---|
| Megaphone | Kokoro `bm_george`, speed 0.95, then band-pass 480–3400 Hz, soft clipping and a short slapback. Panned 40% left. | Level and official. Processed once and saved; the same file plays at 1.2 s and 48.3 s. |
| Director | Phonon `Delia` | Low and quick to the point, so "Cut!" sounds routine. |
| Maya | Phonon `Everly` | Soft and relaxed, which suits warm and distracted. |
| Leo, "Don't!" | Kokoro `am_liam`, speed 0.9, re-pitched with the WORLD vocoder (upward jump, brief break, breathiness) | Neither voice tool has an emotion setting. |
| Maya's scream | `Everly` saying "Ah!", resynthesised near 1 kHz with roughness | The long "Aaaah!" lines came out as babble or a short "Ah". |
| Sound mixer | Kokoro `af_nicole` | Close and quiet, for "Playback standing by." |
| Crew | Kokoro `am_eric`, speed 1.1 | "Five minutes on the dolly." |

## Sound
All effects and the score are synthesised in `work/audio.py`: traffic, swing, watch tick, gravel, fence, light relays, work-light hum, a crew murmur made from reversed voice lines, and the drone, heartbeat and shimmer that stop on "Cut!". The film measures about -20.6 LUFS. That is quiet for the web, but it keeps the near-silence before the ending.

## How I checked it
I looked at stills and contact sheets of the whole film, read spectrograms, and ran Whisper on the film and on short excerpts. Both megaphone lines, "Don't!", "Cut!", Maya's line, the reset and both crew lines transcribe correctly. **I could not hear it.** The scream, the effects, the score and the balance need a human ear.

## Time taken
About 40 minutes in all (18:16 to 18:55). The stages overlapped and these are approximate.

| Part | Time |
|---|---|
| Reading designs, casting voices, test lines | 5 min |
| First picture batch (25 prompts, shared graphics card) | 21 min |
| Sound effects, score and mix (while pictures rendered) | 10 min |
| Picture second passes | 8 min |
| Renderer, stills and fixes | 12 min |
| Each full render | under 1 min |
| This write-up | 2 min |

## Where it differs from the script, and what's weak
- Leo looks younger and smoother than his sheet. His stubble and mole come and go, and the face veins move between shots.
- Maya's walk back to him and the other pose changes are short dissolves between stills, not animation. A few show a faint double image.
- The hand-opening shot shows the back of his hand relaxing, then cuts to the palm. The palm never visibly turns up.
- The ending line starts at 48.3 s, not 48.0, so that its /d/ lands on the cut.
- The script's blue-hour grade after the lights go out is flat on Leo's face.
- I dropped the crew shadows crossing the reset wide shot because they looked like glitches.

## Next time
- Use a picture model that accepts the character sheets as references, or train a small one on them.
- Generate each background once and animate cut-out characters over it, so the two-shot is truly locked.
- Record the scream and "Don't!" with a person.
- Check the picture prompts on one take before queueing all of them.
- Have someone listen on a phone and on headphones before calling the mix final.
