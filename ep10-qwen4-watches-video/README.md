# Episode 10: Qwen4 watches video on a 12 GB card

Watch the episode: https://youtu.be/8gBB0k8ZMZU

[Episode 7](../ep07-qwen4-95-and-pictures/) left Qwen4-35B-A3B on an RTX 3060 with 12 GB at about 95 tokens a second,
reading pictures, on Strata. This episode goes back to the same box and the same 4-bit files. It takes Qwen's update to
the model's draft layer, then sends the model a video. Strata accepted the video and dropped it without a word. So we
built the open pull request that adds video to Strata, fixed three things that made it slow, and measured what a clip
costs.

| Part | What we measured | Result |
|---|---|---|
| Draft layer update | Writing speed before and after Qwen's 7 Dec draft layer (3 prompts x 700 tokens) | 90.9 to 97.7 and 102.7 tokens a second (two runs) |
| Draft layer update | Unsloth's own figures for the update, on one B200 (not ours) | 2nd guess right 0.49 to 0.68, 3rd guess 0.16 to 0.54 |
| Video on Strata as installed | A 4-second red then blue clip, sent as `video_url` | 200 OK, 41 prompt tokens (the question alone), and "I don't see any video attached" |
| The video build | Pull request #1609 as written: Strata's own server tests | 2,821 passed, 27 skipped, 0 failed |
| The video build | Red then blue clip | "red for the first two seconds, then blue" (at about the 2-second mark) |
| The video build | A clip counting 1 to 5 | Every digit at the right time: 0.5, 1.5, 2.5, 3.5, 4.5 s |
| The video build | Writing speed with video built in | 99.7 tokens a second |
| What a clip costs | Tokens for a 15-second clip | 3,464 prompt tokens with the question: about 220 for each second of video |
| Making it quick | First word on a 15-second clip, video read on the processor, then on the card | 16.3 s, then 4.9 s. The card's reader takes 1,128 MiB while it works |
| Making it quick | Adding a second clip to the same chat | About 40 s (both clips read again), then 3.9 s (only the new one) |
| Making it quick | A follow-up message about an uploaded video | The whole video again with every message, then 303 bytes |
| The cold open | A 14.4-second AI-generated anime fight clip, first word after Send | 3.9 s in the web chat; 5.4 s through the API (twice) |
| Card memory | How much Strata can hand back while running (`--vram-elastic on`) | 5,202 MiB: the expert cache goes from 6,224 to 1,024 MiB |
| A smaller box | GTX 1060 Mobile 6 GB, 14 GB RAM, Strata's Compact build | 5.8 tokens a second |

This folder holds what was run and what came back: our changes to the pull request as one patch, the script that
runs the video build beside the installed Strata, the test scripts, and every record they wrote. There are no model
weights, videos or recordings here. The recordings are on the results page: https://claude.ai/artifact/8edSuNWiyHYdbRERSadSoT

## What it ran on

The same box as [episode 7](../ep07-qwen4-95-and-pictures/README.md#what-it-ran-on): an RTX 3060 with 12 GB in the
16-lane slot, an Intel i9-9900X with 10 cores and 53 GB of memory, and Qwen4-35B-A3B in Unsloth's UD-Q4_K_XL build
([huggingface.co/unsloth/Qwen4-35B-A3B-GGUF](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF)): part 1 is 24.7 GB,
part 2 (the lookup table) 11.5 GB.

| | |
|---|---|
| Strata | 0.2.29, Control 0.1.78, its engine 0.1.77 for CUDA 13 |
| Settings | 128K context, pictures on, draft layer on, thinking on (effort high) unless a test turns it off, `--vram-elastic on` |
| Video build | [Pull request #1609](https://github.com/Niko1221/Strata/pull/1609) at `b7240524`, on main at `7db50583`, plus [`video-build/our-fixes.patch`](video-build/our-fixes.patch) |
| Video reader | `strata-vision` from the pull request, built for CUDA (sm_86) with gcc-13 |
| Smaller box | GTX 1060 Mobile 6 GB, i5-8300H, 14 GB memory, Strata 0.2.29 with its CUDA 12 engine, the Compact build |
| Measured | 11 and 12 December 2026, one run of each unless a row says otherwise |

Speed is always the same three prompts (a CSV parser in Python, how a refrigerator works, a train word problem), 700
tokens each at temperature 0, averaged: [`tests/speed.py`](tests/speed.py).

## Part 1: Qwen's update to the draft layer

Qwen4 has a small extra layer that guesses the next few tokens; the full model only checks the guesses
([episode 7](../ep07-qwen4-95-and-pictures/README.md#part-1-the-draft-layer)). On 7 December Qwen published new weights
for that layer (revision `e45bb95`). The rest of the model did not change.

Unsloth's figures for the update ([`MTP/README.md`](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF/blob/main/MTP/README.md),
llama.cpp on one B200, 3 draft tokens), not ours:

| Draft layer | Accepted (1st / 2nd / 3rd guess) | Speed-up |
|---|---|---|
| Before, built in | 0.87 / 0.49 / 0.16 | 1.31x |
| After, built in | 0.85 / 0.68 / 0.54 | 1.51x |

Strata builds its own draft-layer files from Qwen's weights, not from Unsloth's file, so there is nothing large to
download. Strata Control 0.1.78 builds them from `e45bb95`:

```bash
strata update --yes --stop-model          # Control 0.1.75.2 to 0.1.78
# Strata rebuilds the draft layer on the next launch. Ours runs from our own copy of the files, which skips the
# automatic rebuild, so we moved the old prepared folder aside first:
mv <data folder>/models/qwen4-35b-a3b/prepared/UD-Q4_K_XL/mtp-rt <the same>.mtp-rt.before
strata launch --model-path <folder with the two GGUF files> --model ud-q4_k_xl --family qwen4-35b-a3b \
  --data-dir <data folder> --context 128k --vision on --mtp on --thinking on --effort high --tune quick \
  --listen <your-box> --port 8001 --no-api-key --no-tui --yes
```

| When | Strata | tokens a second |
|---|---|---|
| Start, 11 Dec | Control 0.1.75.2, the old draft layer | 90.9 |
| After the update, 11 Dec | Control 0.1.78, the new draft layer, two runs | 97.7 and 102.7 |
| Episode 6, 6 Dec | Draft layer off | 74 |

The "before" figure is one run. Every speed we took is in
[`records/speed-and-memory-2026-12-11-12.md`](records/speed-and-memory-2026-12-11-12.md).

## Part 2: the video that vanished

Qwen4 can read video: its model card has a video example, and its picture reader has the weights for it. Strata, as
installed, reads text and pictures only. A video sent to it is not refused. It is dropped:

```text
POST /v1/chat/completions   text: "This is a short video. What color is shown first and what color after? One sentence."
                            video_url: data:video/mp4;base64,... (a 4-second clip, red then blue)
HTTP 200 OK
answer:        "I don't see any video attached to your message — could you try uploading it again (or share the frames) so I can tell you the colors?"
prompt tokens: 41
```

41 tokens is the question alone ([`records/silent-drop-installed-strata.txt`](records/silent-drop-installed-strata.txt)).
The same check the same evening, with a longer question, came to 49 tokens with the video and 49 without
([`records/installed-strata-before-2026-12-11.jsonl`](records/installed-strata-before-2026-12-11.jsonl)). Someone else
had already reported it as [issue #9027](https://github.com/Niko1221/Strata/issues/9027).

Video support was written in October, as [pull request #1609](https://github.com/Niko1221/Strata/pull/1609)
(1,012 lines added, 63 removed, 34 files). Others tested it. Strata's owner answered on 20 November that video is a
new kind of input, so it is a product decision, and the pull request stays open until it is decided.

## Part 3: building the video version

We built the pull request and ran it beside the installed Strata, with the same settings. Strata's own files are not
changed, and `strata-video.sh back` returns to the installed one. Qwen4 did not write any of this: we did, with a coding
agent helping. Our changes on top of the pull request are 145 lines in two files
([`video-build/our-fixes.patch`](video-build/our-fixes.patch), described in part 5).

```bash
mkdir -p ~/strata-video && cd ~/strata-video
git clone https://github.com/Niko1221/Strata.git && cd Strata
git fetch origin pull/1609/head:pr-1609 && git checkout pr-1609     # we built b7240524
git apply ../our-fixes.patch                                         # copy it from video-build/ first

# The video reader, for an NVIDIA card. nvcc 12.4 needs gcc-13 or older as the host compiler.
cmake -G Ninja -S terminal/tools/vision -B ../build-vision-cuda -DCMAKE_BUILD_TYPE=Release -DSTRATA_PORTABLE=OFF \
  -DSTRATA_VISION_CUDA=ON -DCMAKE_CUDA_ARCHITECTURES=86 -DCMAKE_C_COMPILER=/usr/bin/gcc-13 \
  -DCMAKE_CXX_COMPILER=/usr/bin/g++-13 -DCMAKE_CUDA_HOST_COMPILER=/usr/bin/g++-13
cmake --build ../build-vision-cuda --target strata-vision -j 16

# Run it on port 8001 in place of the installed Strata, with the settings of a launch you already use
cp <this folder>/video-build/strata-video.sh ~/strata-video/
STRATA_LAUNCH_JSON=~/.local/state/strata/launch/<your launch>.json STRATA_HOST=<your-box> ~/strata-video/strata-video.sh start
STRATA_PRESET=<your preset> ~/strata-video/strata-video.sh back      # back to the installed Strata
```

`CMAKE_CUDA_ARCHITECTURES=86` is the RTX 30 series; use your card's. `strata-video.sh` copies your launch's config, points
it at the pull request's server and video reader, turns on the reader's GPU setting, and keeps its logs and state
under `~/strata-video`. A plain `strata launch`, the Strata app or a Strata update goes back to the build without video.

| Check | Result |
|---|---|
| Strata's server tests (`serve`), on the pull request before our fixes | 2,821 passed, 27 skipped, 0 failed, including the pull request's 9 video tests |
| `/health` | `"videos": true` |

## Part 4: how the model watches a video

From Qwen's model card and `video_preprocessor_config.json`: the model takes **2 frames a second**. Each pair of
frames is merged into one moment (`temporal_patch_size` 2), and each moment is preceded by its time as text, such as
`<1.2 seconds>`. Then it becomes tokens, like words.

On our box each moment came to about 220 tokens, so a second of video is about 220 tokens. Our 15-second test clip came
to 3,464 prompt tokens with its question. Long clips fill the context quickly.

The tests ([`tests/vtest.py`](tests/vtest.py), suite `pr`; the clips from [`tests/make-test-clips.sh`](tests/make-test-clips.sh)),
thinking off, temperature 0:

| Test | Answer | Prompt tokens |
|---|---|---|
| Red then blue, 4 s | "The video begins with a solid red screen, which transitions to a solid blue screen at approximately the 2-second mark." | 961 |
| The same question with no video | "I'm unable to answer this question because I cannot see or analyze videos..." | 49 |
| Digits 1 to 5, 5 s | 1 at 0.5 s, 2 at 1.5 s, 3 at 2.5 s, 4 at 3.5 s, 5 at 4.5 s | 1,191 |
| Digits, sent the Anthropic way (`/v1/messages`, a `video` block) | "1, 2, 3, 4, 5" | |
| A 15-second clip, described with times | Chronological, with times | 3,464 |
| Writing speed, video build | 99.7 tokens a second | |

Every answer is in [`records/video-build-tests-2026-12-11.jsonl`](records/video-build-tests-2026-12-11.jsonl).

## Part 5: making it quick

The first version worked but felt slow. Three fixes, all in [`video-build/our-fixes.patch`](video-build/our-fixes.patch)
or `strata-video.sh`:

1. **The video reader on the card.** Turning frames into tokens ran on the processor, about a second of work for each
   second of video. `strata-video.sh` sets the reader's GPU setting (`"vision": {"gpu": true}` in the run config).
   The reader takes about 1.1 GB of the card while it works: with `--vram-elastic on` the expert cache makes room,
   and takes the memory back after 2 minutes without a picture or video.
2. **Each video read once.** Strata keeps the tokens of videos it has read. The key it filed them under included the
   token budget, which depends on how many videos are in the conversation. So adding a second video changed the key
   of the first, and both were read again. The patch takes the budget out of the key, and reuses an earlier reading
   when it fits the new budget.
3. **The video uploaded once.** The web chat sent the whole video again, as base64, with every message. A 200 MB
   video came to about 267 MB a request, over the server's 256 MiB limit, so it failed. The patch adds
   `POST /v1/uploads/video`: the chat uploads the file once and then sends a short reference to it
   (`strata-upload:<id>`), 303 bytes for a follow-up.

A three-turn chat ([`tests/vturns3.py`](tests/vturns3.py)), thinking off, 15-second clip then a 10-second one:

| Turn | Before the fixes | After |
|---|---|---|
| 1. A 15-second clip, first word | 16.3 s | 4.9 s |
| 2. A follow-up question | 0.2 s | 0.2 s |
| 3. A second clip added | About 40 s (both clips read again) | 3.9 s (only the new clip) |

[`records/video-turns-2026-12-12.txt`](records/video-turns-2026-12-12.txt). Writing speed after the fixes: 97.8
tokens a second.

## Part 6: the cold open

A 14.4-second AI-generated anime fight clip (1440 x 832) and the question "What's going on in this clip?", thinking off, the clip
never read by the server before:

| How | First word | Prompt tokens |
|---|---|---|
| Through the API on the box ([`tests/coldopen.py`](tests/coldopen.py)), twice | 5.4 s | 4,446 |
| In the web chat, the video reader started fresh, the upload done before Send | 3.9 s | |

The answer describes two animated girls fighting in a traditional wooden hall, one with orange hair, the other with
pink hair and sunglasses ([`records/cold-open-anime-2026-12-12.txt`](records/cold-open-anime-2026-12-12.txt)). The clip is
not in this repository.

## Part 7: what you need to run it

| | |
|---|---|
| A card | Strata's own builds: Compact for 12 GB (11.49 GB), Balanced for 24 GB (22.64 GB), Ultra for 32 GB (28.08 GB), from [its page](https://huggingface.co/strata-engine/Qwen4-35B-A3B-Strata). Each also needs the 11.5 GB lookup table, so Compact is about a 23 GB download |
| Memory | 11.5 GB of ordinary memory for the lookup table, whatever the build |
| Smaller | A GTX 1060 Mobile with 6 GB and 14 GB of memory runs Compact at 5.8 tokens a second |
| Coding agents | `strata connect opencode` prints the settings ([`records/strata-connect-opencode.txt`](records/strata-connect-opencode.txt)). It lists the model's input as text only (`"input": ["text"]`): add `"image"` to send pictures |
| Card memory back | `--vram-elastic on`, then `POST /v1/vram`. Ours gave back 5,202 MiB: the expert cache went from 6,224 to 1,024 MiB (3,125 experts to 514), and back to 6,226 MiB |

How much slower it writes with the memory given back: episode 7 measured the same setting, the same 514 experts
on the card: 68.8 tokens a second writing code, against 98.6 with nothing lent
([episode 7's skill](../ep07-qwen4-95-and-pictures/skill/run-qwen4-faster-with-pictures-on-12gb/SKILL.md)).

Video is not in Strata. What runs here is the open pull request and our fixes; a Strata update removes it until you
build it again.

## Files

| Path | What it is |
|---|---|
| [`video-build/our-fixes.patch`](video-build/our-fixes.patch) | Our changes on top of pull request #1609 at `b7240524`: the reading key, the upload, the web chat's upload |
| [`video-build/strata-video.sh`](video-build/strata-video.sh) | Starts and stops the video build in place of the installed Strata, with your launch's settings |
| [`tests/speed.py`](tests/speed.py) | The three speed prompts |
| [`tests/vtest.py`](tests/vtest.py) | Text, picture, video and speed checks against a server, suites `before`, `pr`, `after`, `speed` |
| [`tests/vturns3.py`](tests/vturns3.py) | The three-turn chat with two clips |
| [`tests/coldopen.py`](tests/coldopen.py) | One clip, one question, time to the first word |
| [`tests/make-test-clips.sh`](tests/make-test-clips.sh) | Makes the red and blue clip, the digits clip and the four-colour picture |
| [`records/`](records/) | Everything the tests wrote, the first silent-drop test, `strata connect opencode`, and every figure in the episode by paragraph (`figures-by-paragraph.json`) |
| [`skill/`](skill/) | A skill that walks a coding agent through the video build on its own box |
