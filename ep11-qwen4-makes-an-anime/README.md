# Episode 11: Qwen4 runs an anime shoot on a 12 GB card

Watch the episode: https://youtu.be/6KScihY_CXc

Qwen4-35B-A3B runs on Strata on an RTX 3060 with 12 GB, and fills most of the card. This episode puts a 14B video
model on the same card. Strata lends card memory for each shot and takes it back after. Qwen4, working in OpenCode,
runs the shoot for a six-shot anime scene, The Wrong Summon: it starts every shot, listens to the takes, makes two
again, and hands back the scene. Three more short films were made on the same card the day before.

| Part | What we measured | Result |
|---|---|---|
| Making room | Strata lending card memory for one shot, and taking it back | 21 ms for the first loan (1 to 29 ms over the run); 237 to 679 ms back |
| Making room | Strata's experts on the card, before and during a loan | 3,173 slots, then 514. Card used: 11,339 MiB, then about 6,049 MiB |
| Making room | The box's own memory with both models loaded | Peak 43.7 GiB of 53 GB; swap full at 8.0 GiB |
| Sharing the card | One sampling step of the video model, the same settings | 23.3 s with the card to itself, 23.3 s with Qwen4 loaded and quiet, 45.5 s with Qwen4 working |
| Sharing the card | Qwen4 writing, by what is on the card | 97.5 tokens a second with all its memory, 61.7 lent, 37.8 lent while the video model renders |
| Sharing the card | One warm take, 5.17 s of video at 960 x 544, 8 steps | 3 min 35 s with the card to itself, 3 min 45 s with Qwen4 loaded and quiet |
| The run | Qwen4 making The Wrong Summon in OpenCode | 1 h 13 min 52 s, 2 messages from us, 8 takes, 40 min 36 s on the card |
| The run | Energy, the graphics card only | 102.1 Wh in the 8 takes; 169.3 Wh over the whole session |
| Three earlier films | 21 shots at 1344 x 768 | 50 takes, 5.9 hours on the card, 983 Wh; one 8-step take 11 min 43 s (median of 28) |

This folder holds the script and the skill for sharing the card, and the records of the run. There are no model
weights, videos, keyframes or prompts here.

## What it ran on

The box from [episode 10](../ep10-qwen4-watches-video/README.md#what-it-ran-on): an RTX 3060 with 12 GB in the
16-lane slot, an Intel i9-9900X with 10 cores and 53 GB of memory, and an 8 GB swap file.

| | |
|---|---|
| Language model | Qwen4-35B-A3B in Unsloth's UD-Q4_K_XL build, on Strata with episode 10's video build, 128K context, pictures and video on, `--vram-elastic` |
| Video model | HyperFlow H3 Flash 14B, reference to video, in WanGP's 8-bit build (`MiniMax-H3-Ref2VA-HyperFlow-Flash-14B_int8_convrot.safetensors`), through WanGP at `9dd430f` (10 December) |
| Video settings | 960 x 544, 8 steps, 124 frames (5.17 s at 24 fps), one keyframe a shot, H3's own sound |
| Speech recognition | Whisper large-v3-turbo on the same card, to check the lines |
| Agent | OpenCode 2.5.1, Qwen4 with thinking on (effort high) |
| Production | Patchbay, our own app for running models. It is not in this repository |
| Measured | 14 December 2026 (The Wrong Summon) and 13 December (the three earlier films) |

The card, power, memory and swap were logged once a second. Strata's log gave each request's speed and each loan.
Each take's record gave its step times, peak memory and energy.

## Making room

Strata keeps the busiest experts of the model on the card and the rest in ordinary memory. Started with
`--vram-elastic`, it can keep fewer on the card while it runs, and lend the space.

Before each shot, the card's memory was borrowed with one request to Strata (`POST /v1/vram`, `reserve_mib` 6656).
Strata dropped from 3,173 expert slots on the card to 514, and left 5,862 MiB free. When the shot was done, a second
request (`reserve_mib` null) gave the memory back. Qwen4 kept answering throughout, with fewer experts on the card.

- 8 loans over the session, lent 52 min 39 s of 1 h 13 min 52 s.
- Lending took 1 to 29 ms. Giving back took 237 to 679 ms.
- With Strata's picture reader on the card, or for speech recognition, the loan changed size: 8,704 MiB kept free at
  514 slots, or 2,048 MiB at 1,799 to 2,571 slots.
- The box's memory peaked at 43.7 GiB (44,708 MiB), and the 8 GiB swap filled. That is what this box used, not a minimum.

## Sharing the card

The memory is lent, but the card's compute is shared. Every sampling step of the 8 takes, against what Qwen4 was
doing in that step (Strata's log):

| | Steps | One step |
|---|---|---|
| The card to itself (a separate run, the same model and settings, 14 Dec 05:27) | 34 | 23.3 s (23.0 to 23.9) |
| Qwen4 loaded and quiet (working less than 5% of the step) | 40 | 23.3 s (23.0 to 23.5) |
| Qwen4 working (more than 60% of the step) | 12 | 45.5 s (35.3 to 46.2) |

A step took 1.96 times as long while Qwen4 worked. With Qwen4 loaded and quiet, a warm take was 10 s longer than with
the card to itself, almost all of it in reading the prompt (8.9 s against 3.3 s).

Qwen4's writing speed, requests of 50 tokens or more:

| What was on the card | Requests | Tokens a second |
|---|---|---|
| All 3,173 expert slots | 63 | 97.5 (83.8 to 119.0) |
| 1,799 or 2,571 slots, picture reader or speech recognition on the card | 61 | 90.8 (75.9 to 105.9) |
| 514 slots, lent to the video model, nothing rendering | 18 | 61.7 (53.8 to 96.8) |
| 514 slots, the video model rendering | 31 | 37.8 (23.1 to 65.2) |

Episode 7 measured 68.8 tokens a second at the same 514 slots with nothing else loaded
([episode 7](../ep07-qwen4-95-and-pictures/README.md)).

## The run

The six shots of The Wrong Summon, one keyframe and one shot description each. Qwen4 got them in a folder, with
notes on how to use Patchbay, and one request: go through the handoff and make the film in Patchbay.

| Shot | Take | Whole take | Model | Qwen4 working | First step | Later steps | Energy | Picked |
|---|---|---|---|---|---|---|---|---|
| 01 | 1 | 453.9 s | loaded | 72% | 154.5 s | 34.1 s | 17.5 Wh | yes |
| 02 | 1 | 469.6 s | loaded | 99% | 66.1 s | 45.8 s | 19.2 Wh | yes |
| 03 | 1 | 355.2 s | loaded | 60% | 77.1 s | 29.2 s | 14.5 Wh | |
| 04 | 1 | 224.7 s | warm | 0% | 23.0 s | 23.2 s | 10.0 Wh | yes |
| 05 | 1 | 226.3 s | warm | 0% | 23.3 s | 23.4 s | 10.1 Wh | yes |
| 06 | 1 | 224.3 s | warm | 0% | 23.2 s | 23.3 s | 10.1 Wh | yes |
| 01 | 2 | 259.1 s | loaded | 3% | 38.9 s | 23.3 s | 10.7 Wh | |
| 03 | 2 | 222.4 s | warm | 0% | 23.0 s | 23.1 s | 10.0 Wh | yes |

"Loaded" means the video model was opened for that take; "warm" means it was already open. Every take peaked at 9.1 to
9.5 GB of the card, up to 170 W and 75 C.

- It found the card nearly full, looked into what held it, read Patchbay's code and worked out the lending. We sent
  one message to confirm it.
- It ran shots 01 and 02 one at a time and kept working while they rendered. Then it queued 03 to 06 together, and
  was quiet from the end of 03.
- After the six, it ran speech recognition on every clip. In 01 it heard "ancient garden" for "ancient guardian". In
  03 the words were right but the line started about 2.3 s late. It made both again, kept the better take of each, and
  wrote down what it heard and where.
- It joined the six picked takes into a 31.6 s raw scene and handed it back with a benchmark table and a report.
- OpenCode: 169 model turns, 197 tool calls, 52,188 tokens written plus 87,397 thinking, three compactions at about
  82,000 tokens of context.

The cut, the sound effects, the music and the title in the episode were made by hand afterwards.

## The three earlier films

Made on 13 December on the same card, at 1344 x 768, with 8 steps for every finished shot.

| Film | Shots | Takes | On the card | Energy |
|---|---|---|---|---|
| My Dad Is the Final Boss | 6 | 34 (22 of them small tests) | 167.1 min | 457.1 Wh |
| The Last Human on Earth | 7 | 8 | 94.4 min | 262.9 Wh |
| The Whole Time | 8 | 8 | 94.0 min | 263.1 Wh |

## Share the card yourself

[`share-the-card/`](share-the-card/) has a small script that does the borrowing, a lock so that only one job uses
the card at a time, and a skill that teaches a coding agent to use them. During the run, Patchbay did the same
borrowing by itself. The script was written from it afterwards and tested on the same box.

You need Strata started with `--vram-elastic`, a video model (we used WanGP), and enough ordinary memory for both.

## The models and tools

| | Made by | Where |
|---|---|---|
| Qwen4-35B-A3B | Qwen | [huggingface.co/Qwen/Qwen4-35B-A3B](https://huggingface.co/Qwen/Qwen4-35B-A3B), in Unsloth's GGUF: [huggingface.co/unsloth/Qwen4-35B-A3B-GGUF](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF) |
| Strata | Niko1221 | [github.com/Niko1221/Strata](https://github.com/Niko1221/Strata) |
| HyperFlow H3 Flash | Video Rebirth | [huggingface.co/VideoRebirthAI/hyperflow-h3-flash](https://huggingface.co/VideoRebirthAI/hyperflow-h3-flash) |
| WanGP and its 8-bit H3 builds | DeepBeepMeep | [github.com/deepbeepmeep/WanGP](https://github.com/deepbeepmeep/WanGP), [huggingface.co/DeepBeepMeep/MiniMax-H3](https://huggingface.co/DeepBeepMeep/MiniMax-H3) |
| OpenCode | | [opencode.ai](https://opencode.ai) |

MiniMax H3 and HyperFlow H3 Flash come under the MiniMax H3 Community License. HyperFlow's model page says the licence
restricts territory: it is not licensed in the EU, the UK, South Korea or the US without prior authorization from
MiniMax. Read the licence on the model pages before you download.

## Files

| Path | What it is |
|---|---|
| [`share-the-card/share-card.sh`](share-the-card/share-card.sh) | Borrows card memory from Strata, runs one job under a lock, gives the memory back |
| [`share-the-card/SKILL.md`](share-the-card/SKILL.md) | The skill for a coding agent |
| [`share-the-card/README.md`](share-the-card/README.md) | How to use them, and what we tested |
| [`records/takes-2026-12-14.csv`](records/takes-2026-12-14.csv) | One row a take: times, memory, power, energy, seed |
| [`records/run-2026-12-14.md`](records/run-2026-12-14.md) | The loans, the step times, Qwen4's speeds, the session and the box |
| [`records/three-films-2026-12-13.csv`](records/three-films-2026-12-13.csv) | One row a take for the three earlier films |
