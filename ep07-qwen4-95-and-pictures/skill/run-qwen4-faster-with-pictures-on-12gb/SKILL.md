---
name: run-qwen4-faster-with-pictures-on-12gb
description: On a Linux box with a 12 GB NVIDIA card that already runs Qwen4-35B-A3B (Unsloth's 4-bit GGUF) on Strata, do what Weights & Watts episode 7 did. Measure the current speed, turn on Strata's draft layer, turn on pictures, lend card memory to another program and take it back, and check each step with the same four speed prompts. Use when someone wants Qwen4 faster on a small card, wants it to read pictures, or wants a picture model to share the card with it.
---

# Qwen4 at 95 tokens a second, with pictures, on a 12 GB card

This follows episode 7 of Weights & Watts. The scripts and figures it refers to are in the same repository, in
`ep07-qwen4-95-and-pictures/`. Read its README first. If Strata is not set up yet, do episode 6's skill first
(`ep06-qwen4-three-times-faster/skill/`).

What the episode measured on an RTX 3060 (12 GB) and an Intel i9-9900X, Strata 0.2.28, 32K context, thinking off:

| | Writing a story (t/s) | Writing code (t/s) | Reading 17K tokens (t/s) | Expert slots on the card |
|---|---|---|---|---|
| Strata, draft layer off | 73.0 | 74.1 | 1,918 | 3,613 |
| Strata, draft layer on (`--mtp on`) | 84.0 | 95.7 | 1,910 | 3,141 |
| Draft layer and pictures on (`--vision on`) | 84.0 | 96.5 | 1,901 | 3,141 |

And at 128K with pictures and the draft layer on, with card memory lent (`POST /v1/vram`):

| Lent | Expert slots | Writing a story (t/s) | Writing code (t/s) |
|---|---|---|---|
| none | 3,151 | 83.3 | 98.6 |
| 3 GB (3,584 MiB reserved) | 1,799 | 80.0 | 86.7 |
| 5.7 GB (6,656 MiB reserved) | 514 | 68.9 | 68.8 |

## Ground rules

- Ask the person before anything that downloads more than 1 GB, needs the admin password, or installs system
  packages. Say the size.
- Change one thing at a time and measure after each change, so every gain has a cause.
- Before you stop or restart a Strata server, check whether anything else uses it, and ask.
- Report what happened, with the numbers as measured. If a step fails, show the error and go back one step. Do not
  work around it quietly.
- These are one box's numbers, one run each. Present the person's own numbers beside them.

## 0. What you need

- The scripts from `ep07-qwen4-95-and-pictures/run-1-engines/`: `quick-strata.py` and `vision-strata.py`. They need
  only Python 3.
- A long text file of the person's own, about 64,000 characters. `quick-strata.py` cuts a 4K and a 17K prompt from
  it.
- Strata's launch line as the person runs it today. Ask for it, or find it in Strata's run config.

## 1. Measure what they have now

With their Strata server running:

```bash
python3 quick-strata.py http://127.0.0.1:8001 before my-long-text.txt
```

It sends four prompts (a 400-word story, a short JavaScript function, and three-line summaries of the 4K and 17K
cuts), thinking off, temperature 0. It prints reading and writing speed for each, the drafts offered and accepted, and
how many tokens came from Strata's conversation cache. It writes `quick-strata-before.json`. Keep it.

If `cache_tokens` is above 0 on the long prompts, the prompt was not read in full and the reading speed is not
comparable. Restart the server, or run the test once more after something else has filled the cache.

## 2. Turn on the draft layer

Add `--mtp on` to their launch line and launch again. For the episode's speed test the line was:

```bash
strata launch --model-path <folder with the two GGUF files> --family qwen4-35b-a3b --model ud-q4_k_xl \
  --data-dir <data folder> --context 32k --vision off --thinking off --tune skip --mtp on \
  --listen 127.0.0.1 --port 8001
```

What to expect:

- The first start with `--mtp on` prepares the layer's files, which took 117 s on the episode's box. Later starts
  took 24 to 45 s.
- Strata's engine log says how much card memory the layer took and how many experts now fit. On the episode's box:
  `draft layer loaded ... 931 MiB of VRAM`, and `expert cache 3141 slots` in place of 3,613. The card total stays the
  same, because Strata fills whatever is free with experts.
- On a card of 12 GB or less, a launch without `--mtp` may start without the layer. Once the files are prepared, a
  plain launch may load it. Say `--mtp on` or `--mtp off` explicitly so the person knows which they have.

Run `quick-strata.py` again with the label `mtp-on`. Expect writing to rise, more on code than on a story, and
reading to stay about the same. In the episode code went from 74.1 to 95.7 and the story from 73.0 to 84.0.

## 3. Turn on pictures

Run `strata launch ... --plan` with `--vision on` added first, and read what it says it will download. If the
person's model folder has no picture reader file (`mmproj-*.gguf`), the plan says "About 0.9 GB to download: the
picture reader". Ask before going on. On the episode's box `mmproj-F16.gguf` sat beside the model's files and nothing
was downloaded.

Then launch with `--vision on` and run `quick-strata.py` with the label `vision-on`. With the model's own GGUF files,
Strata puts the picture reader on the processor at up to 300 tokens a picture, so text speed should not change: in
the episode 84.0 and 96.5 against 84.0 and 95.7.

To check the pictures themselves, edit `TESTS` at the top of `vision-strata.py` to use pictures of the person's own,
each with a question and the words a right answer must hold, then:

```bash
python3 vision-strata.py http://127.0.0.1:8001 vision-on <folder with the pictures>
```

Expect about 2.4 to 2.8 s a picture, and the first one slower. Small text is where it slips: in the episode it read a
line number in a code screenshot as 131 where the answer was 331. `BUILD=1` asks it to rebuild a calculator
screenshot as one HTML page (it expects `calculator.jpg` in the folder): 19 to 24 s in the episode.

`--vision gpu` and a higher token limit were not applied by the launch for our own GGUF files. Do not promise them.

## 4. Lend card memory and take it back (only if the person wants a second program on the card)

Strata's engine has `--vram-elastic`. With it on, the server can hand card memory to another program and take it
back. In the episode it was turned on in a copy of the launch's run config:

1. Find the run config for their launch in `$HOME/.local/state/strata/launch/` (a JSON file named after the model and
   context, for example `ud-q4_k_xl-128k.json`). Copy it to a new name ending in `-elastic.json`.
2. Add `"vram_elastic": true` to the copy. Ask before changing the original.
3. Start that profile: `strata runtime start --profile launch-<name>-elastic`.
4. Check the first line of the engine log (`engine started: ...`) for `--vram-elastic`. If it is not there, stop and
   tell the person: the key was not picked up.

Then lend and take back:

```bash
curl -s -X POST http://127.0.0.1:8001/v1/vram -H 'content-type: application/json' -d '{"reserve_mib": 6656}'
nvidia-smi --query-gpu=memory.used --format=csv
python3 quick-strata.py http://127.0.0.1:8001 lend6656 my-long-text.txt
curl -s -X POST http://127.0.0.1:8001/v1/vram -H 'content-type: application/json' -d '{"reserve_mib": null}'
nvidia-smi --query-gpu=memory.used --format=csv
```

What to expect, from the episode: lending 6,656 MiB took 0.06 to 3.2 s, the card went from 11,336 to 6,084 MiB, and
514 expert slots were kept. Taking it back took 0.5 s. Writing code fell from 98.6 to 68.8 t/s and the story from
83.3 to 68.9. Strata's lowest expert cache is 1,024 MiB, so it will not lend below that.

One caution on reading speed with memory lent: in the episode's test the same prompts had just been read, so Strata
took all but 5 tokens of each from its conversation cache, and the reading figures (44 to 50 t/s) are for those 5
tokens. Look at `cache_tokens` in the person's own rows before saying anything about reading speed. To measure it,
send a long prompt that has not been read before.

A second program (the episode used ComfyUI with Z-Image Turbo, about 6.5 GB) can then load in the memory that was
lent. When it is done, take the memory back. In the episode one picture beside Qwen4 took 30 s, 10 of them starting
the picture server.

## 5. Report

One short table: the person's card, Strata version and launch line, then for each step (before, draft layer,
pictures, memory lent) the story and code writing speed, reading speed on the 17K prompt, and expert slots, with the
episode's figures beside each. Say which steps were skipped and why, and whether any reading figure came from the
cache.

Do not leave `--no-api-key` in a launch line unless the person asks and the port is closed to everyone else. Without a
key, anyone who can reach the port can use the model and its file tools.
