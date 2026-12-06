# Episode 6: Qwen4-35B-A3B on a 12 GB card, three times faster

Watch the episode: (link added once it is public)

[Episode 5](../ep05-qwen4-35b-a3b/) ran Qwen4-35B-A3B on an RTX 3060 with 12 GB at 25 tokens a second. Two viewers wrote in with faster numbers on similar cards, and one of them named the engine: Strata. This episode goes back to the same box, the same 4-bit file and the same prompts, and measures what each change is worth.

| | Episode 5 | Now |
|---|---|---|
| Writing | 25 tokens a second | 74 on Strata (about 38 on llama.cpp's best setting) |
| Reading a 17,211-token prompt | 95 tokens a second, 186.5 s | 1,831 tokens a second, 9.4 s |
| 3D solar system, one chat turn | 75.3 s | 25.2 s |
| Calculator, in Qwen Code | 9 min 39 s | 3 min 47 s |
| Sliding puzzle, in Qwen Code | 19 min 56 s | 2 min 21 s |
| 3D mini golf in Next.js, in Qwen Code | 60 min 42 s | 18 min 54 s |
| Energy for the golf run | 137.0 Wh | 71.4 Wh |

This folder holds what was run and what came back: the scripts, every figure they recorded, the servers' own logs, every request Qwen Code sent, and every file the model wrote, including the two puzzle tries that failed.

There are no model weights here and no pictures or recordings.

## What it ran on

| | |
|---|---|
| Card | RTX 3060, 12 GB. It started the day in a slot wired for 4 PCIe lanes and was moved to the 16-lane slot (PCIe gen 3) |
| Processor | Intel i9-9900X, 10 cores |
| Memory | 57 GB |
| Disk | NVMe, with the model's files on it |
| System | Ubuntu 26.04.1, NVIDIA driver 595.99.02 |
| Model | Qwen4-35B-A3B in Unsloth's UD-Q4_K_XL build, the same two files as episode 5: [huggingface.co/unsloth/Qwen4-35B-A3B-GGUF](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF) |
| Engines | llama.cpp b12977 and b13024, ik_llama.cpp at commit d6960b3, and Strata 0.2.28 with its Qwen4 engine 0.1.75.1: [huggingface.co/strata-engine/Qwen4-35B-A3B-Strata](https://huggingface.co/strata-engine/Qwen4-35B-A3B-Strata) |
| Agent | Qwen Code, on a second computer, talking to the box over the network |

All of it was measured on 6 December 2026. One run of each unless a row says otherwise.

## What made it faster, in the order we found it

**1. A bigger reading batch (free).** Most of this model's experts sit in system memory, and to read a long prompt llama.cpp sends them over the PCIe link to the card. `-ub 4096 -b 4096` makes fewer, bigger trips. On the 4-lane slot the 17K prompt went from 95 to 444 tokens a second. Writing speed did not change.

**2. The card in a 16-lane slot (a screwdriver).** `nvidia-smi -q` showed the link at 4x of a possible 16x. After the move, the same batch setting read the prompt at 864 tokens a second, nine times the starting figure. Check yours:

```bash
nvidia-smi --query-gpu=pcie.link.width.current,pcie.link.width.max --format=csv
```

**3. llama.cpp settings (a morning).** The best we found on this card: the experts of 7 layers on the card (`--n-cpu-moe 33`), the 4096 batch and one MTP draft. Story 38.1 tokens a second, code 44.8, and the 17K prompt read at 932. Everything else we tried is in [`run-1-llama-cpp-speed/`](run-1-llama-cpp-speed/), including the settings that crashed.

**4. Strata (a viewer's suggestion).** The same files, prepared once into Strata's own format (27 GB of disk). Story 74.5 tokens a second, code 73.5, 73 after the 17K prompt, and that prompt read in 9.4 s at 1,831 tokens a second. Details in [`run-2-strata/`](run-2-strata/).

Why it is faster, from Strata's own log: the model has 10,240 experts (40 layers of 256). llama.cpp puts whole layers of experts on the card. Strata picks single experts, keeps 3,649 of them on the card in 7.1 GB, and swaps them as it runs. In our app runs about 86% of the experts a request needed while writing were already on the card. The card ran at 99% and about 164 W while writing, against an average of 65 W under llama.cpp.

## The same four jobs on Strata

Same prompts and the same agent as episode 5. Strata at 128K context, thinking on, effort high.

| Job | Episode 5 | Now | Requests | Tokens written | Result |
|---|---|---|---|---|---|
| Solar system (one chat turn) | 75.3 s | 25.2 s | 1 | 1,560 and 78 of thinking | Sun, 3 planets, a moon, stars, drag to orbit. 72.5 tokens a second |
| Calculator | 9 min 39 s | 3 min 47 s | 8 | 17,208 | All 7 hand checks pass |
| Sliding puzzle | 19 min 56 s | 2 min 21 s, on the third try | 4 | 9,137 | `node test.js`: 10 of 10 pass, and it plays |
| Mini golf | 60 min 42 s | 18 min 54 s | 40 | 77,929 | Three holes, a ramp, water, a turning windmill, a scorecard. The conversation reached 105,097 tokens |

Two things to read with that table:

- Episode 5's puzzle time includes about 6.5 minutes spent queued behind Qwen Code's background requests. Those were switched off before this episode (the tip in episode 5's README), so the puzzle's 8.5 times is partly that.
- The puzzle failed twice on Strata before it worked. Both times the model thought for about 16,000 tokens (16,070 and 16,273), then stopped inside its thinking, so the agent got nothing back. We switched on `reasoning_close_retry` in Strata's settings for the model and ran it again. The third try thought for 7,873 tokens and finished without the retry firing. The logs of both failed tries are in [`run-3-apps-on-strata/logs/`](run-3-apps-on-strata/logs/).

Energy for the golf run: 71.4 Wh (card 46.2, processor 25.2) against 137.0 Wh (card 62.8, processor 74.2). The card averaged 147 W against 65 W, for under a third of the time. Power is read from the parts, not at the wall.

## What is in each folder

| Folder | What it is |
|---|---|
| [`run-1-llama-cpp-speed/`](run-1-llama-cpp-speed/) | The speed tests on llama.cpp and ik_llama.cpp: the scripts, the records, 31 server logs, and a README with every row |
| [`run-2-strata/`](run-2-strata/) | Strata's launch commands, its launch and engine logs, and its settings file before and after the one change we made |
| [`run-3-apps-on-strata/`](run-3-apps-on-strata/) | The four jobs: prompts, the run script, Qwen Code's event logs and every API request, and every file the model wrote in `work/` |
| [`skill/`](skill/) | A skill that walks a coding agent through the same steps on your box |

In the logs and records the home folder is written as `~`, the box's network address as `<box>` (in the scripts, `127.0.0.1`) and the second computer as `<mac>`. Nothing else in them was changed.

The two long prompts were made from our own working notes (4,140 and 17,211 tokens), so they are not here. `quick.py` takes any long text file; use one of your own of about 64,000 characters.

## Run it again

1. Start from episode 5's folder: the model files, llama.cpp and the server scripts are described in [its README](../ep05-qwen4-35b-a3b/README.md).
2. Check the card's link width with the command above. If it says 4 or 8 and your board has a 16-lane slot, that is the first thing to change.
3. For llama.cpp, add `-ub 4096 -b 4096` to the server's flags, then try `--n-cpu-moe 33` with one MTP draft (the flags are in [`run-1-llama-cpp-speed/README.md`](run-1-llama-cpp-speed/README.md)). Measure with `quick.py`:

   ```bash
   python3 quick.py http://127.0.0.1:8001 my-label my-long-text.txt
   ```

4. For Strata, install it from its page, then launch it on the files you already have. The command we used is in [`run-2-strata/README.md`](run-2-strata/README.md). The first start prepares the model and needs 27 GB of free disk.
5. For the agent jobs, run [`run-qwen.sh`](run-3-apps-on-strata/run-qwen.sh) with `MODEL=qwen4-35b-a3b-ud-q4_k_xl` and a job's name (`calculator`, `puzzle`, `golf`).

One caution: we started Strata with `--no-api-key`, on a private network address only. Strata itself warns that without a key anyone who can reach the port can use the model and its file tools. Leave that flag out unless the port is closed to everyone else.

## Hand it to your coding agent

Copy [`skill/make-qwen4-35b-a3b-faster-on-12gb/`](skill/make-qwen4-35b-a3b-faster-on-12gb/) into your agent's skills folder (for Claude Code, `~/.claude/skills/`), or give your agent a goal, for example:

> Read `ep06-qwen4-three-times-faster/README.md` in github.com/kushalsharma/weights-and-watts and the skill in `skill/`. Check this machine's card link first. Then measure my current speed, apply the changes one at a time and show me my numbers beside the ones in the README. Stop and ask before anything that needs the admin password, opens the case or downloads more than 1 GB.

## Still open

Strata settings we have not tried: `--mtp on`, `--kv k8v4` or `q4_0`, `--set prefill=8192`, `--effort low`. Its tuner does not run for this model, so they have to be set by hand.

## More

- The results page, with the pages the model wrote running in your browser: https://claude.ai/artifact/LGH9oZZGmX5eRYSipW6jxe
