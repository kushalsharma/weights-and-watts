# Episode 5: Qwen4-35B-A3B on a 12 GB card

Watch the episode: (link added once it is public)

Qwen4-35B-A3B came out on 3 December 2026. It has 35 billion parameters, and about 3 billion of them work on each token. Unsloth's 4-bit build is two files, 24.7 GB and 11.5 GB. The card is an RTX 3060 with 12 GB. The episode runs the model with llama.cpp, measures how fast it writes and what it draws, and gives it real work through Qwen Code: a calculator, a paper boat game, a sliding puzzle, a bug fix and a 3D mini golf game. It also runs the calculator job on Qwen3.8-27B, the model people were using on cards this size before.

This folder holds what was run and what came back: the commands and scripts, every figure they recorded, the server's own logs, every prompt, every request Qwen Code sent, and every file the agent wrote.

There are no model weights here and no pictures or recordings. The weights come from Unsloth's page and the engine from llama.cpp's releases.

## What it ran on

| | |
|---|---|
| Card | RTX 3060, 12 GB |
| Processor | Intel i9-9900X, 10 cores |
| Memory | 57 GB |
| Disk | NVMe, with the model's files on it |
| System | Ubuntu 26.04.1, NVIDIA driver 595.99.02 |
| Engine | llama.cpp b12977, the official CUDA 12.8 build for Ubuntu |
| Agent | Qwen Code 0.29.4, on a second computer, talking to the server over the network |

## The model, and which files

| | |
|---|---|
| Model | Qwen4-35B-A3B, by Qwen: [huggingface.co/Qwen/Qwen4-35B-A3B](https://huggingface.co/Qwen/Qwen4-35B-A3B). Apache 2.0 |
| The build we ran | Unsloth's UD-Q4_K_XL: [huggingface.co/unsloth/Qwen4-35B-A3B-GGUF](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF) |
| The files | `Qwen4-35B-A3B-UD-Q4_K_XL-00001-of-00002.gguf` (the model, 24.7 GB) and `-00002-of-00002.gguf` (the engram, 11.5 GB), downloaded on 4 December 2026 |
| Inside | 40 layers. Three of every four are Gated DeltaNet layers, the fourth looks back over the conversation. 256 experts per layer, 8 picked for each token plus one always on. The engram is a lookup table the model reads by the last two or three tokens, with no maths on the card |

[`run-1-setup/model-files.sha256`](run-1-setup/model-files.sha256) has the SHA-256 of each file we ran. If yours differ, Unsloth has updated the upload, and your numbers may differ from ours for that reason alone.

## What is in each folder

| Folder | What it is |
|---|---|
| [`run-1-setup/`](run-1-setup/) | `download.sh` and `pdl.py`: how the files were fetched. `model-files.sha256`. The three server scripts: `serve-mume.sh` (32K context, every expert in memory), `serve-agent.sh` (128K, for the coding agent) and `serve-27b.sh` (Qwen3.8-27B, all on the card) |
| [`run-2-load-speed-power/`](run-2-load-speed-power/) | Loading, speed, memory and power under four settings. [`bench.py`](run-2-load-speed-power/bench.py) is the script as run, `run-all.sh` ran it four times. Its own [README](run-2-load-speed-power/README.md) has the table |
| [`run-3-agent-tests/`](run-3-agent-tests/) | The five agent jobs in Qwen Code and the 27B's calculator. `prompts/` has each prompt, `fixtures/` the bug fix's starting project, `work/` every file the agent wrote, `logs/` the server logs, Qwen Code's event log and every API request. [`RESULTS.md`](run-3-agent-tests/RESULTS.md) has the tables |
| [`run-4-direct-chat/`](run-4-direct-chat/) | The calculator and the solar system asked straight to the model in a chat app, with episode 4's wording. The pages it wrote, and what we checked on each |

In the logs and records the box's home folder is written as `~`, and the box's network address as `<box>` (in the scripts, `127.0.0.1`). Nothing else in them was changed.

## Loading, speed and power

Unsloth's own command does not fit a 12 GB card ("unable to allocate CUDA0 buffer"). Every setting keeps the experts in system memory with `--cpu-moe`, except the last, which moves the experts of 10 of the 40 layers onto the card (`--n-cpu-moe 30`). 32K context, thinking off, temperature 0. Power is read from the parts (the card's own reading, the processor's energy counter), not at the wall.

| Setting | Ready | On the card | Writing speed | Card | Processor | Wh per 1,000 tokens |
|---|---|---|---|---|---|---|
| Engram on the SSD | 3.4 s | 4.1 GB | 25.0 tokens a second | 54 W | 82 W | 1.64 |
| Engram in memory | 8.9 s | 4.1 GB | 25.1 | 55 W | 82 W | 1.64 |
| With MTP, 2 drafts | 3.7 s | 4.5 GB | 25.7 | 52 W | 87 W | 1.66 |
| Experts of 10 layers on the card | 5.0 s | 9.6 GB | 30.9 | 74 W | 82 W | 1.50 |

- The engram on the SSD costs nothing against having it in memory, and loading it into memory adds 11 GB of memory use and five seconds.
- Using the card's spare memory for experts is what made it faster: 24%, from the same files.
- "Ready" is from a warm page cache: emptying it needs the admin password on the box, so it is not a true cold start.

One run of each. The prompts are at the top of `bench.py`.

## The agent jobs

Qwen Code on a second computer, the model on the box through `serve-agent.sh`: 128K context, one request at a time, the experts of 8 layers on the card (`--n-cpu-moe 32`), Qwen's thinking-mode sampling. Each job in a new empty folder, in a new session, with approval mode `yolo`.

| Job | Time | Requests | Tokens written | First reply after | Result |
|---|---|---|---|---|---|
| Calculator | 9 min 39 s | 10 | 9,639 | 4 min 2 s | All hand checks pass. It wrote its own test harness and fixed two real bugs it found |
| Paper boat game | 19 min 37 s | 6 | 24,652 | 7 min 17 s | Start screen, play, rocks, lanterns, capsize, best score saved, space to replay |
| Sliding puzzle, four files | 19 min 56 s, about 6.5 of them waiting | 4 | 15,946 | 16 min 45 s | `node test.js` passes. Checked against all 181,440 boards a 3×3 puzzle can reach |
| Bug fix | 3 min 37 s | 6 | 1,433 | 2 min 16 s | The exact one-line fix, tests untouched |
| Mini golf, Next.js and three.js | 60 min 42 s | 34 | 74,253 | 2 min 2 s | Three holes, a ramp, a turning windmill, a scorecard. 1,495 lines in 13 files |

The golf hour used 137 Wh (card 62.8, processor 74.2): the card averaged 65 W and the processor 73 W. The other jobs' energy is estimated from that average; only golf's was logged in full.

Where the time went: every new session starts with Qwen Code's instructions, about 13,400 tokens, read at about 115 tokens a second, so about two minutes before the first word. After that the cache holds. Most of the rest is writing, and most of what it writes is thinking.

### One tip if you try this

After each answer, Qwen Code sends two small requests in the background, one to save memory and one to guess what you will type next. On a server that answers one request at a time, each makes the model read the whole conversation again, two to three minutes here. That held the puzzle up by about 6.5 minutes. Switch the suggestions off in `~/.qwen/settings.json`:

```json
{ "ui": { "enableFollowupSuggestions": false } }
```

## Qwen3.8-27B on the same calculator job

huihui's abliterated Qwen3.8-27B in its 2-bit UD-Q2_K_XL build (10.0 GB), all of it on the card, through `serve-27b.sh`: 48K context (64K did not fit), q8_0 cache.

| | Qwen4-35B-A3B, 4-bit | Qwen3.8-27B, 2-bit |
|---|---|---|
| Time | 9 min 39 s | 18 min 2 s |
| Tokens written (mostly thinking) | 9,639 | 19,946 |
| Reading speed | 105 to 115 tokens a second | 470 to 530 |
| Writing speed | 24.1 to 24.6 | 19.2 |
| Average power while working | card 65 W, processor 73 W | card 185 W, processor 43 W |
| Energy | about 22 Wh, from its average power | 66.2 Wh, measured |
| Hand check, six cases | 6 of 6 | 5 of 6: 200 × 15% gives 6000, where it should be 30. None of its own 21 tests tried it |

The two use the box in opposite ways: Qwen4 keeps most experts in memory and works the processor, the 27B sits on the card and runs it near its limit. The 27B reads a long prompt four times faster, so it wins every step that is mostly reading. It lost here because it thought twice as long and wrote slower. This is one job, one run each.

## Run it again

You need about 40 GB free on a fast disk, a Linux box with an NVIDIA card and its driver, and enough memory to hold the experts: ours had 57 GB and a 12 GB card. We measured only this one box.

1. Download the two model files from Unsloth's page (or run `download.sh`, which needs `pdl.py` beside it), and compare them with [`model-files.sha256`](run-1-setup/model-files.sha256).
2. Download llama.cpp b12977 from [its release page](https://github.com/ggml-org/llama.cpp/releases/tag/b12977): `llama-b12977-bin-ubuntu-cuda-12.8-x64.tar.gz` and `cudart-llama-b12977-bin-ubuntu-cuda-12.8-x64.tar.gz`, unpacked into `~/llama-b12977/`.
3. Start the server with one of the scripts in [`run-1-setup/`](run-1-setup/). Change `M=` to your folder. Leave out `flock ~/gpu.lock`: that is our box's own rule for sharing the card. The scripts listen on `127.0.0.1`; to reach the server from another computer, as we did, use the box's own address.
4. For the speed table, run [`bench.py`](run-2-load-speed-power/bench.py) after changing `LLAMA`, `M` and `DISK` at its top. It needs only Python 3, and reads the processor's energy counter under `/sys/class/powercap/`, which on most systems only root can read until you allow it.

   ```bash
   python3 bench.py gpu-experts ./my-run
   ```

5. For the agent jobs, install Qwen Code, start `serve-agent.sh` with `EXPERTS="--n-cpu-moe 32"`, and run [`run-qwen.sh`](run-3-agent-tests/run-qwen.sh) with a job's name (`calculator`, `game`, `puzzle`, `bugfix`, `golf`). It reads the prompt from `prompts/` and writes the job into `work/`.
6. Hold your numbers up against ours.

## Hand it to your coding agent

[`skill/`](skill/) has a skill that walks a coding agent through all of this: checking the machine, the downloads, the server, the speed test and one agent job, stopping to ask before anything big. Copy `skill/run-qwen4-35b-a3b-on-12gb/` into your agent's skills folder (for Claude Code, `~/.claude/skills/`), or give your agent the folder and a goal, for example:

> Read `ep05-qwen4-35b-a3b/README.md` in github.com/kushalsharma/weights-and-watts and the skill in `skill/`. Check this machine first. Then set up Qwen4-35B-A3B with llama.cpp the way it describes, run `bench.py` with the `gpu-experts` setting, and show me my numbers beside the ones in the README. Stop and ask before anything that needs the admin password or downloads more than 1 GB.

## More

- The results page, with the pages the model wrote running in your browser: (link added once it is public)
