# Sonnet 5.5 makes the film: the moments worth showing

From the Claude Code session for both prompts (the script, then the film), 7 December 2026. Times are Mac local time (IST). Source: Claude Code's own session log (not in this repository), read whole on 9 December: 55 tool calls, no questions asked, no stops. The companion file for Qwen4 is `qwen-film-moments.md`.

**One limit of this log:** its 23 thinking blocks are saved empty. Unlike Qwen4's log there are no thoughts to quote, so everything here comes from what it ran, what came back, its five short status lines and its two closing messages. Quotes are Sonnet's own words unless marked as tool output.

## How it went about it

1. **18:10:36 to 18:14:39, the script.** One read of `script.md`, one write: 19 shots timed to 0.1 s, 17 spoken words, no narrator. Its closing message says what it did not do and what it invented: "I only wrote the file and haven't checked it by playing it through anywhere" and "I made up the characters' looks, the watch, the setting details and the director's personality, since the source script has none."
2. **18:16:32, setting up.** It loads all five skills in one second, looks at the four character pictures, reads both voice lists, and asks ffmpeg which filters it has and Python whether it has an image library. Python doesn't, so it makes its own Python environment in its temporary folder (pillow, numpy, scipy). Nothing on the Mac is changed.
3. **18:17:35, every picture from one script.** `pictures.py` holds one fixed block of words each for the style, Leo, Maya, the zombie makeup, the dusk playground and the lit set, and builds 25 prompts from them: three takes each, seed 7. All 25 are queued in 13 seconds. The thumb is already asked for "isolated on a plain flat solid bright green background", so cutting it out was the plan before any picture existed.
4. **18:17:54, casting by transcript, in bulk.** While the pictures draw, one command records 30 audition files and transcribes every one with word times: six voices for the megaphone, four for the director (two lines each), five for Maya, five for Leo's "Don't!", two crew lines and four screams. It takes six minutes.
5. **18:39:25, looking at pictures in sheets.** It never opens the 75 pictures one by one. `fetch.py` pastes each batch into labelled contact sheets and it reads four sheets. For the eight pictures it will draw on, it makes a second sheet with pixel rulers along the edges, so it can read off coordinates.
6. **18:49:33, its own renderer.** `render.py`, about 400 lines, draws all 1,200 frames in Python:
   - a camera that moves over each still, local warps for the grip and the finger slip, a focus pull, grain and a dusk regrade of the lit pictures;
   - Leo's blink, drawn as a skin-coloured oval and a dark line for a tenth of a second;
   - Maya's lips: it had asked the picture model for the same two-shot with her "mouth open while talking", and it blends that picture over the closed-mouth one, inside an oval on her face, by how loud her line is in each frame;
   - the vein makeup as drawn strokes, and the thumb: keyed off its green background, the forearm lengthened "so it leaves the frame", then moved across the palm.
   It checks three sheets of stills before the first full render, which takes 53 seconds.

## The same walls Qwen4 hit

7. **"Cut!" misheard.** Kokoro's `af_kore` says "Cut!" and Whisper hears "Good." (Qwen4's first voice came back as "Got it".) Three other voices read as "Cut." and it takes Phonon's Delia.
8. **The voices can't scream.** Asked to say "Aaaaaaaah!", three Kokoro voices speak sentences instead. Whisper's transcripts: "Oh, there you are.", "And that's how you do it, you know?" and "And there you are, Lilihut." Phonon's Zoey gives a short "Ah". Its status line: "The TTS voices can't scream, so I'll synthesize that one". It records Maya's voice saying "Ah!" and stretches and roughens it with the WORLD vocoder. Whisper hears the result as "AHHHHHHHHH".
9. **The thumb.** The first batch's thumb "came out as a pointing finger" (its making-of). Where Qwen4 gave up after three tries, it asks for something the picture model can draw, a thumbs up on a green screen, and does the wipe itself in the renderer.
10. **No music model.** Its score is maths too: a drone of five sine tones (36.7 to 146.8 Hz) with a slow wobble, cut dead on "Cut!". The watch tick, swing creak, fence rattle and work-light hum are all built from noise and sines in `audio.py`. The crew murmur is its own rejected audition takes, low-passed, reversed and overlapped.
11. **No `drawtext`.** Its contact-sheet command asks ffmpeg to stamp the time on each frame and gets "No such filter: 'drawtext'", the same wall as Qwen4's title card. The command already had a plain version after `||`, so it carried on with unlabelled sheets and never needed a title card.

## Where it lost time or skated past a check

12. **18:24:03 to 18:34:04, ten idle minutes.** It starts a blocking wait for the pictures. On the shared card the 75 pictures take about 21 and a half minutes, and the wait runs into Claude Code's 10-minute limit. Nothing else happens in those ten minutes. After that it works on the sound while the pictures finish, and says: "The sound mix is built and I'm waiting on the picture renders, which are slower than expected because the graphics card is shared."
13. **Five crashes in its own code.** No image library, the vocoder's import (fixed by pinning `setuptools<70`), a negative array size in `audio.py`, a wrong call in `render.py`, and a size mismatch in its "Don't!" test. Each is fixed in the next step.
14. **It installed something.** `pyworld`, from PyPI, into its own temporary environment, for the cracked "Don't!" and the scream. Qwen4 installed nothing.
15. **18:51:47, "Sodon't!".** Whisper hears its pitch-bent "Don't!" as "Sodon't!", and after a tweak as "Thedon'ts!". It writes a test of five source voices at two crack strengths. The test crashes after the first voice. Both versions of that first voice read "Don't!", and it takes it. The other four were never tested.
16. **18:54:30, the last check has a hole.** Its final pass transcribes four short excerpts. "Don't!" and both megaphone lines read right, and it measures the last frames to confirm the cut to black. The excerpt for "Cut!" (20.35 to 21.7 s) comes back empty, and it does not follow up. Its making-of then says every line transcribes correctly. The two earlier whole-film passes did have "Cut." (at 20.38 and 20.64 s), and our own Whisper run of the finished film finds every line (`README.md` in this folder).
17. **Quieter after the fix.** The first render measured -19.2 LUFS. After it raised the ambience and swapped its limiter for plain scaling, the final film is -20.6 LUFS. Its making-of calls that "quiet for the web" and gives a reason for keeping it.

## The sign-off

18. **18:54:53.** "I checked it with stills, spectrograms and transcription, and the spoken lines transcribe correctly. **I couldn't actually hear it**, so please listen once for the scream, the effects, the score and the overall balance." Then its three weakest points, unasked: Leo "looks younger than his design" and his stubble, mole and face veins change between shots; "this is moving stills", with a faint double image on some pose changes; and "his palm never visibly turns up".

## The pattern

- It plans around a limit before it meets it: the green background for the thumb, the fallback after `||`, the mouth-open picture for the lips.
- It writes tools and reads summaries: four scripts (`pictures.py`, `fetch.py`, `audio.py`, `render.py`), contact sheets, spectrograms. 55 tool calls for the whole film.
- It has the same blind spot as Qwen4, and judges sound the same way, by transcript and by numbers. It picked the first "Don't!" that Whisper could read. The difference is in what it says at the end: Qwen4 wrote "verified, shipped"; Sonnet wrote that it could not hear it and listed what is weak.
- It took no detours. No invented request, no loop on one choice, no question to the user.
- Not everything it claims was checked at the end (the "Cut!" excerpt).
- The comparison is not like for like in one respect: Sonnet ran in Claude Code and Qwen4 in Qwen Code, each with its own agent. The prompts, skills and tools were the same.

## Where in the recording

Our screen recording of both runs (not in this repository) (2 h 15 min 39 s), started 16:49:12. Offsets are wall clock minus the start, assuming the recording was never paused. Not checked against a frame.

| Moment | Clock | In the file |
|---|---|---|
| 1. Script prompt sent | 18:10:36 | 1:21:24 |
| 1. Script written | 18:14:39 | 1:25:27 |
| 2. Film prompt, skills loaded | 18:16:30 | 1:27:18 |
| 3. 25 prompts queued | 18:17:48 | 1:28:36 |
| 4. Auditions start | 18:17:54 | 1:28:42 |
| 7, 8. Auditions back: "Good.", "Oh, there you are." | 18:24:00 | 1:34:48 |
| 12. The blocking wait starts | 18:24:03 | 1:34:51 |
| 12. The wait times out | 18:34:04 | 1:44:52 |
| 14. Installs the vocoder | 18:34:14 | 1:45:02 |
| 10. `audio.py` written | 18:35:58 | 1:46:46 |
| 12. "The sound mix is built" | 18:36:33 | 1:47:21 |
| 5. First contact sheets | 18:39:25 | 1:50:13 |
| 9. Second pass, the green-screen thumb | 18:39:50 | 1:50:38 |
| 5. The sheet with rulers | 18:46:14 | 1:57:02 |
| 6. `render.py` written | 18:49:33 | 2:00:21 |
| 6. First full render starts | 18:50:20 | 2:01:08 |
| 11. "No such filter: 'drawtext'" | 18:51:24 | 2:02:12 |
| 15. "Sodon't!" | 18:51:47 | 2:02:35 |
| 15. Other takes of "Don't!" | 18:53:17 | 2:04:05 |
| 16. Final render, last checks, into Patchbay | 18:54:30 | 2:05:18 |
| 18. "I couldn't actually hear it" | 18:54:53 | 2:05:41 |
