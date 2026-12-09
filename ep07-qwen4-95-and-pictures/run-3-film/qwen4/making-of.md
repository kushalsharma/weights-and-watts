# Making of *Infected — script two: the hands*

A 52.5-second anime short, built end-to-end on this Mac from `script.md` to `film.mp4`.
Finished film: `film.mp4` (1920x1080, 24 fps, H.264 + AAC 192k stereo), also in Patchbay
as production `ep7-qwen4-infected-film`, step **"INFECTED — the hands — final cut"** (`n_zj4tflwl5p`).

## What was made

- **Picture:** 23 shots from stills — 21 generated anime frames (`z-image-turbo-int8` on the box,
  wide 1344x768) turned into moving shots with ffmpeg `zoompan` (push-ins, handheld drift,
  the one whip-pan on the lunge, shake on the scream), plus a 0.3 s black hold and a title card.
  25 clips total, concatenated losslessly.
- **Sound:** 12 voice takes (4 roles) and 19 synthesized cues (traffic beds, room tone, swing creak,
  watch tick, three-note motif, dissonance swell, relay click, sub-bass pulses, struck piano note),
  placed on a 52.5 s timeline with `adelay`/`amix`, limited to −0.5 dBFS peak.
- **Story:** the six beats of `script.md`, worked out shot-by-shot in `anime-script.md`
  (23 shots, second-by-second tables, color script, 12-cue sound sheet).

## Timeline (wall clock, Dec 7)

| Part | When | Notes |
|---|---|---|
| Shooting script (`anime-script.md`) | 16:48–16:51 | from the 6-beat `script.md` |
| Voice recording + Whisper verification | from 17:12 | run **in parallel** with picture generation |
| Picture first pass: 21 steps, 34 takes | 17:12–17:28 | background job, `gen_images.sh` |
| Sound design (19 cues) + final mix | 17:26–17:28 | `build_audio.sh`, `mix_audio.sh` |
| Reshoots: 6 shots + palm variant | → 17:39 | `gen2.sh`, after reviewing every take |
| Clip renders (25 clips, 1080p24) | → 17:47 | `render_clips.sh` |
| Title card + assembly + verification | → 17:57 | the two blockers below cost ~10 min |
| Patchbay upload | after verification | step `n_zj4tflwl5p` |

## Voices, and why

| Role | Voice | Engine | Why |
|---|---|---|---|
| Maya | **Everly** | Phonon | warm young female; reads "Your veins are smudged again." flat and distracted, no comedy timing — the intimacy *is* the joke. Same voice for the scream (pitch-up + tremolo in ffmpeg). |
| Leo | **Hugh** | Phonon | young male, brittle enough for a one-word "Don't." |
| Megaphone PA | **Preston** | Phonon | flat, bored bureaucracy. Recorded **dry** on purpose; processed twice — band-passed and distant for beat 1 (`highpass=550, lowpass=3400`, short echo), then full-range, volume-boosted and soft-clipped (`asoftclip type=tanh`) for the ending. Same take, two rooms. |
| The Director | **Miles** | Phonon | see below. |

The director role was the one that failed verification. Kokoro's `bm_george` said "Cut!" and Whisper
heard **"Got it"** — wrong word, rejected. I tested three Kokoro alternates (`bmdaniel`, `michael`,
`edwin`), all rejected the same way, then Phonon's **Miles**, which transcribed as a clean "Cut!".
I re-recorded his reset line ("Reset from the warning.") with Miles too, so the off-screen authority
is one voice, not two. Rule learned: *verify the exact exclamation before assigning the role.*

Every kept take passed `tools/transcribe` (Whisper small) before it went into the mix.

## Pictures, and the consistency trick

All 27 generation steps share the same prompt fragments — a STYLE block ("clean 2D anime film still,
crisp lineart, soft cel shading, painterly background…"), full descriptions of LEO and MAYA taken from
the `characters/` references, a PARK block (quarantine playground, golden hour) and a SETLIGHT block
(work lights, crane, crew) for the on-set beats. Repeating the fragments verbatim is what kept the two
kids looking identical across 40+ frames.

I reviewed **every take** one by one. Six shots were reshooted for real errors (sh10 lunge pose,
sh12 blocking, sh13 daylight + wrong hair, sh17 missing hand-hold, sh21 red bleed, sh14 sky continuity),
plus one extra palm variant (sh21c, prompted "absolutely no red, no blood").

Two things the model would not draw, and how the film adapted:

- **The vein on the lunging arm.** Never appeared in any take. The lunge now reads through the whip-pan,
  motion blur and a 25% push-in instead of the anatomy.
- **The thumb wiping the palm.** Also never drawn. The horror beat became a **jump-cut**: sh20 shows a
  two-branch fork, hard cut to sh21c's four-branch palm — the line grew *between* cuts, which is
  arguably scarier than the wipe.

## Sound design in one paragraph

Three audio worlds: the "real" world (distant traffic bed, watch tick, swing creak), the horror swell
(a three-note descending motif under the vein, killed dead mid-swell by "Cut!"), and the set (room tone,
generator hum, kit rustle — and **no tick**: on set, there is no time). The ending returns the opening
ambience exactly — the trap — then one sub-bass pulse, the processed megaphone, and a single struck
piano note into black.

## Verification (what I checked before calling it done)

- `ffprobe`: 52.5 s, h264 1920x1080 24 fps, aac 24 kHz stereo. Mix peak −0.5 dBFS (`volumedetect`).
- Frames pulled at 2/14/20/21.8/27/35/47/51 s and viewed: characters consistent, the set reveal lands
  on "Cut!", the palm jump-cut is clean, title card renders.
- `transcribe` on the final mix caught five of six lines: "Don't." (19.0), "Cut." (20.6),
  "Your veins are smudged again." (25.6), "Reset from the warning." (34.0), "Leo, you are infected."
  (48.1). The sixth — the band-passed distant megaphone at ~4 s — was missed by the full-file pass but
  transcribed perfectly from the isolated segment ("Leo, you are infected.", 3.7–5.4 s), so it is
  present and intelligible, just buried by design.

## The two blockers, honestly

1. **Title card.** This ffmpeg build has no `drawtext`, and the ImageMagick fallback died in ghostscript
   (`FailedToExecuteCommand 'gs'`), leaving a blank PNG and a black-on-black clip. Fixed by rasterizing
   the card with a small Swift/AppKit script (`work/shots/title.swift`).
2. **Concat paths.** `concat` resolves `file` entries relative to the *list file's* directory, so
   `file 'clips/c01.mp4'` in `clips/list.txt` opened `clips/clips/c01.mp4`. Fixed by writing bare names.

## What I would do better next time

1. **Probe micro-actions early.** Two story-critical actions (arm vein, thumb wipe) were never
   drawable. A 3-take probe step per risky action, before committing blocking that depends on it.
2. **Verify TTS on the hardest line first.** "Cut!" is the whole pivot of the film; testing it on
   candidate voices before recording everything would have skipped four rejected takes.
3. **Distant VO needs a level floor.** The band-passed opening line is audible but sits under the
   bed; if a line carries the story, keep it 2–3 dB hotter than "realistic", and verify it in
   isolation, not just in the full mix.
4. **Toolchain knowledge up front:** no `drawtext` in this ffmpeg, broken ghostscript for ImageMagick,
   concat path semantics, `asoftclip` has no `level_in`, `aevalsrc` wants `sample_rate`. All now
   encoded in the scripts.
5. **Keep the parallelism.** Recording voice while pictures generated in the background saved ~15 min;
   do it again by default.
6. **Review every take.** It is the only reason the consistency errors (hair, blocking, sky) were
   caught. The reshoot loop is cheap next to a wrong film.