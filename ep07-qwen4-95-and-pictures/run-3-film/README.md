# Run 3: a 50-second anime short from one script, by Qwen4 and by Sonnet 5.5

7 December 2026. The same two prompts, the same five skills and the same tools, one model each. Qwen4-35B-A3B ran
in Qwen Code on Strata, on the box's RTX 3060, with the card memory lending from run 2 on, so the picture model could
share the card. Sonnet 5.5 ran in Claude Code, as a cloud model, for scale.

Placeholders: `<tools>` is the folder with the voice and transcribe scripts, `<patchbay>` is Patchbay's folder,
`<box>` the box's name in Patchbay, `<your-box>` the box's network address, `<voice-box>` a second computer that ran
Kokoro, and `<film folder>` the folder each run worked in.

## What each model was given

- **The script:** `prompts/script.md`, "Infected, script 2: the hands", with two characters and a twist at the end.
- **Prompt 1** (`prompts/01-polish.txt`): make it the best anime script, second by second, as `anime-script.md`.
- **Prompt 2** (`prompts/02-film.txt`), as a follow-up in the same session: make the 50-second film from that script.
  It has the character designs (two pictures each, not in this repository), and the result goes into Patchbay with a
  `making-of.md`.
- **Five skills** (`skills-qwen4/` and `skills-sonnet/`, the same but for the name of each run's Patchbay production):
  - make-pictures: Z-Image Turbo int8 on the box's RTX 3060, through Patchbay;
  - phonon-voice: Phonon, 102 named voices, on the box's processor;
  - kokoro-voice: Kokoro-82M, 28 voices with a speed setting, on a second computer's processor;
  - transcribe: Whisper small (faster-whisper), with the time of every word;
  - make-video: ffmpeg 9, which has no `drawtext`.
- **Not given:** any video, music or lip-sync model.
- Qwen Code's settings for the folder: `qwen-settings.json`. It needs `model.generationConfig.contextWindowSize:
  131072`. Without it, Qwen Code assumes 1M tokens, never shortens the conversation, and fails with a 400 at 131,072.
  That happened here once, before the setting was added (`prompts/03-carry-on.txt` is what we sent after it).
- Start scripts: `start.sh` (Qwen4) and `start-sonnet.sh 1|2` (Sonnet). Sonnet ran in a folder outside our project,
  so no project settings, skills or notes reached it.

## The two runs

| | Qwen4-35B-A3B (Qwen Code 0.29.5, Strata on the 3060) | Sonnet 5.5 (Claude Code CLI 2.1.314) |
|---|---|---|
| Script | 16:48:43 to 16:51:10, 3,686 words | 18:10:18 to 18:14:39, 4,507 words |
| Film | 17:09:20 to 17:57:53 (about 37 min of work, plus a 3.5 min wait on its invented translation question and 8 min for the 400 error and `/compress`) | 18:16:24 to 18:54:12 |
| Length | 52.5 s, 1920x1080 | 50.0 s, 1920x1080, 2.39:1 letterbox |
| Pictures | 48 takes, 23 cuts | 102 takes, 21 cuts |
| Motion | ffmpeg zooms over stills | its own Python frame renderer: warps, whip blur, lip movement driven by the voice, relighting, a drawn second hand, vein, smear, and a cut-out thumb wipe |
| Voices | 6 lines (Phonon Preston, Hugh, Everly, Miles) | 9 lines from about 20 auditions; Leo's "Don't!" pitch-bent with the WORLD vocoder |
| Sound | ffmpeg sine tones and noise | its own numpy synthesis, many layers |
| Whisper on the whole film | 5 of 6 lines | 9 of 9 |
| Loudness | -15.6 LUFS | -20.6 LUFS |
| Its last message | "verified, shipped" | "I could not hear it", then a list of its weak spots |

Sonnet installed `pyworld` from PyPI into a Python environment in its own temporary folder, for the voice crack.
Qwen4 installed nothing.

The comparison is not like for like in one respect: each model ran in its own agent (Qwen Code and Claude Code). The
prompts, skills and tools were the same.

## How each one went, moment by moment

- `qwen-film-moments.md`: Qwen4's run, with each moment's time.
- `sonnet-film-moments.md`: Sonnet's run, the same way. Its log has no saved thinking, so its moments come from what
  it ran and what it wrote.

## What they wrote

| | Qwen4 | Sonnet 5.5 |
|---|---|---|
| The anime script | `qwen4/anime-script.md` | `sonnet/anime-script.md` |
| Its notes on the making | `qwen4/making-of.md` | `sonnet/making-of.md` |
| Its code | `qwen4/work/`: `gen_images.sh`, `gen2.sh`, `build_audio.sh`, `mix_audio.sh`, `render_clips.sh`, `shots/title.swift`, `clips/list.txt` | `sonnet/work/`: `pictures.py`, `fetch.py`, `audio.py`, `render.py` |

Every file is as the model wrote it, with the placeholders above in place of folder names and addresses.

## The films

The two films are not in this repository. Both are on the episode's results page, and both are linked from the
episode's description.
