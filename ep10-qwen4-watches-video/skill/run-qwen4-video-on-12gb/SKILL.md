---
name: run-qwen4-video-on-12gb
description: On a Linux box with an NVIDIA card that already runs Qwen4-35B-A3B (Unsloth's 4-bit GGUF) on Strata, do what Weights & Watts episode 10 did. Check whether Strata drops video, build the open video pull request (Niko1221/Strata#1609) with the episode's fixes, run it in place of the installed Strata with the same settings, test it with clips whose answers are known, and go back. Use when someone wants Qwen4 on Strata to read video, or asks why their video was ignored.
---

# Qwen4 watching video on Strata, on a 12 GB card

This follows episode 10 of Weights & Watts. The scripts, the patch and the figures it refers to are in the same
repository, in `ep10-qwen4-watches-video/`. Read its README first. If Strata is not set up yet, do episode 6's and
episode 7's skills first (`ep06-qwen4-three-times-faster/skill/`, `ep07-qwen4-95-and-pictures/skill/`).

What the episode measured on an RTX 3060 (12 GB) and an Intel i9-9900X, Strata 0.2.29, 128K, pictures and the draft
layer on, thinking off for every video test:

| | Result |
|---|---|
| A video sent to the installed Strata | 200 OK, prompt tokens = the question alone, the model says nothing was attached |
| Strata's server tests on the pull request, before the episode's fixes | 2,821 passed, 27 skipped, 0 failed |
| Red then blue clip (4 s) | Right colours, change at about 2 s, 961 prompt tokens |
| Digits 1 to 5 (5 s) | Every digit at the right time, 1,191 prompt tokens |
| A 15-second clip | 3,464 prompt tokens: about 220 for each second of video |
| First word on the 15-second clip, video read on the processor, then on the card | 16.3 s, then 4.9 s |
| A second clip added to the same chat, before and after the fix | About 40 s, then 3.9 s |
| Writing speed with video built in | 97.8 to 99.9 tokens a second, against 96.4 to 102.7 on the installed Strata |

## Ground rules

- Ask the person before anything that downloads more than 1 GB, needs the admin password, or installs system
  packages. Say the size.
- Before you stop or restart a Strata server, check whether anything else uses it (open connections on its port, a
  job in progress), and ask.
- Never change the installed Strata's own files or launch configs. The video build runs from its own folder and is
  started and stopped by `strata-video.sh`.
- Report what happened, with the numbers as measured. If a step fails, show the error and go back one step. Do not
  work around it quietly.
- These are one box's numbers. Present the person's own numbers beside them.
- Tell the person plainly: this is an open pull request, not a Strata release. A Strata update, the Strata app or a
  plain `strata launch` goes back to the build without video.

## 0. What you need

- The folder `ep10-qwen4-watches-video/`: `video-build/our-fixes.patch`, `video-build/strata-video.sh` and `tests/`.
  The tests need only Python 3.
- git, cmake 3.24 or newer, ninja, the CUDA toolkit, a host compiler nvcc accepts (gcc-13 for nvcc 12.4), and
  `ffmpeg` and `ffprobe` on the PATH (the video reader runs them). Check each with `--version`. If one is missing,
  ask before installing it. On the episode's box cmake and ninja went into a Python venv (`pip install cmake ninja`),
  with no admin password.
- The JSON of the launch the person runs today, from `~/.local/state/strata/launch/`, and the name of a saved preset
  that starts it again (`strata launch --save-preset <name>` if they have none).
- The card's CUDA architecture: 86 for the RTX 30 series, 89 for the 40 series, 120 for the 50 series.

## 1. See what happens now

Make the test clips, then send one to the running Strata:

```bash
bash tests/make-test-clips.sh ~/strata-video/clips
python3 -I tests/vtest.py http://127.0.0.1:8001 before before ~/strata-video/clips
```

The `before` suite asks a text question, a picture question, the red and blue clip, and the same question with no
clip, then the three speed prompts. It writes `tests/before.jsonl`. If the clip's prompt tokens equal the no-clip
question's (49 and 49 on the episode's box) and the answer says there is no video, the video was dropped. That is
[issue #9027](https://github.com/Niko1221/Strata/issues/9027).

If the clip's prompt tokens are much higher and the answer names red and blue, this Strata already reads video. Stop
and tell the person: nothing here is needed.

## 2. Build the pull request

```bash
mkdir -p ~/strata-video && cd ~/strata-video
git clone https://github.com/Niko1221/Strata.git && cd Strata
git fetch origin pull/1609/head:pr-1609 && git checkout pr-1609
git log -1 --format=%h        # the episode built b7240524
git apply --check <repo>/ep10-qwen4-watches-video/video-build/our-fixes.patch && git apply <the same>
```

If the head is no longer `b7240524`, say so. If the patch does not apply, show `git apply --check`'s output and stop:
the pull request has moved and the patch needs updating by hand.

Then the video reader, on the card:

```bash
cmake -G Ninja -S terminal/tools/vision -B ../build-vision-cuda -DCMAKE_BUILD_TYPE=Release -DSTRATA_PORTABLE=OFF \
  -DSTRATA_VISION_CUDA=ON -DCMAKE_CUDA_ARCHITECTURES=<arch> -DCMAKE_C_COMPILER=/usr/bin/gcc-13 \
  -DCMAKE_CXX_COMPILER=/usr/bin/g++-13 -DCMAKE_CUDA_HOST_COMPILER=/usr/bin/g++-13
cmake --build ../build-vision-cuda --target strata-vision -j "$(nproc)"
```

On the episode's box the build took 6 s with no warnings. If nvcc rejects the compiler ("unsupported GNU version"),
point all three compiler settings at an older gcc.

Optional, and slow (18 minutes on the episode's box): Strata's own server tests, in `Strata/terminal/serve`, run with
pytest the way the repository's own instructions say. The episode ran them on the pull request before its fixes: 2,821 passed, 27 skipped, 0 failed.

## 3. Run it in place of the installed Strata

```bash
cp <repo>/ep10-qwen4-watches-video/video-build/strata-video.sh ~/strata-video/
STRATA_LAUNCH_JSON=~/.local/state/strata/launch/<their launch>.json STRATA_HOST=127.0.0.1 ~/strata-video/strata-video.sh start
curl -s http://127.0.0.1:8001/health
```

`start` stops the installed Strata (`strata launch --stop`), copies the launch's config with the pull request's server
and video reader, turns on the reader's GPU setting, and starts it on the same port. Loading took about a minute on the
episode's box. `/health` must show `"videos": true`. The script holds `~/gpu.lock` while it starts, so it waits if
another job holds the card.

## 4. Test it

```bash
python3 -I tests/vtest.py http://127.0.0.1:8001 pr pr ~/strata-video/clips
python3 -I tests/coldopen.py http://127.0.0.1:8001 <a clip of theirs>.mp4
python3 -I tests/vturns3.py http://127.0.0.1:8001 <a 10 to 20 s clip>.mp4 <a second clip>.mp4
```

What to expect, from the episode:

- `pr`: red then blue "at approximately the 2-second mark"; the digits at 0.5, 1.5, 2.5, 3.5 and 4.5 s; the same
  answer through `/v1/messages` with a `video` block; then speed within a few tokens a second of `before`.
- `coldopen.py`: the time to the first word for a clip the server has not read. A 14.4-second clip took 5.4 s.
- `vturns3.py`: turn 1 about 4.9 s for a 15-second clip, turn 2 (a follow-up) about 0.2 s, turn 3 (a second clip)
  about 3.9 s with `new encodings 1`. If turn 3 shows 2 new encodings, the first clip was read again: the patch did
  not apply.
- About 220 prompt tokens for each second of video, so long clips fill the context fast. The episode tested clips of
  up to 15 seconds only.

The web chat on the same port can attach and drop videos. It uploads each video once (`POST /v1/uploads/video`) and
then refers to it.

## 5. Go back

```bash
STRATA_PRESET=<their preset> ~/strata-video/strata-video.sh back
```

It stops the video build and starts the installed Strata with their preset. Check `/health` shows `"videos": false`
again, or no `videos` key. Leave `~/strata-video` in place unless the person asks to remove it.

## 6. Report

One short table: the person's card, Strata version, the pull request head they built, then the `before` and `pr` rows
(the clip's prompt tokens and answer, the digits, the speed), `coldopen.py`'s first word, and `vturns3.py`'s three
turns, with the episode's figures beside each. Say which steps were skipped and why.

Do not leave a server without an API key on an address others can reach, unless the person asks and the port is
closed to everyone else.
