---
name: make-qwen4-35b-a3b-faster-on-12gb
description: Speed up Qwen4-35B-A3B (Unsloth's 4-bit GGUF) on a Linux box with a 12 GB NVIDIA card, the way Weights & Watts episode 6 did. Checks the card's PCIe link, measures a baseline, raises llama.cpp's reading batch, moves experts onto the card, then sets up Strata on the same files and measures again. Use when someone already runs Qwen4-35B-A3B locally and wants it faster, or wants to repeat the episode's numbers.
---

# Make Qwen4-35B-A3B faster on a 12 GB card

This follows episode 6 of Weights & Watts. The records, scripts and numbers it refers to are in the same repository:
https://github.com/kushalsharma/weights-and-watts/tree/main/ep06-qwen4-three-times-faster. Read that README first. If the model is not set up yet, do episode 5's skill first (`ep05-qwen4-35b-a3b/skill/`).

What the episode measured on an RTX 3060 (12 GB), an i9-9900X and 57 GB of memory:

| | Writing, tokens a second | Reading a 17K prompt, tokens a second |
|---|---|---|
| Start: llama.cpp, default batch, card on 4 PCIe lanes | 25 | 95 |
| Reading batch 4096 | 25 | 444 |
| Card moved to a 16-lane slot | about 31 | 864 |
| llama.cpp's best setting | 38 story, 45 code | 932 |
| Strata 0.2.28 | 74 | 1,831 |

## Ground rules

- Ask the person before anything that downloads more than 1 GB, needs the admin password, installs system packages, or involves opening the case. Say the size.
- Change one thing at a time and measure after each change, so every gain has a cause.
- Report what happened, with the numbers as measured. If a setting crashes, show the error and go back one step; do not work around it silently.
- These are one box's numbers, one run each. Present the person's own numbers beside them.

## 1. Check the card's link

```bash
nvidia-smi --query-gpu=name,memory.total,pcie.link.width.current,pcie.link.width.max,pcie.link.gen.current --format=csv
```

If the current width is 4 or 8 and the maximum is 16, the card may be in a slot with fewer lanes. Tell the person: on the episode's box, moving the card from a 4-lane slot to the 16-lane slot doubled the reading speed. Moving the card is theirs to do, with the box powered off. Do not ask them to do it before step 3 has shown what the batch alone is worth.

## 2. Measure the baseline

With the person's current llama.cpp server running, and a long text file of their own (about 64,000 characters):

```bash
python3 run-1-llama-cpp-speed/quick.py http://127.0.0.1:8001 baseline my-long-text.txt
```

It asks for a story, a code answer and two summaries of the long text, and prints reading and writing speed for each. Keep the output.

## 3. Raise the reading batch

Restart the server with `-ub 4096 -b 4096` added and run `quick.py` again with a new label. Expect reading speed on long prompts to rise several times and writing speed to stay the same. If the server runs out of card memory, try 2048.

At 128K context the 4096 batch needs about 4.7 GB of work space on the card; the episode used 2048 there.

## 4. Put experts on the card, then one MTP draft

Replace `--cpu-moe` with `--n-cpu-moe N`, which keeps the experts of N layers in memory and puts the rest on the card. On 12 GB at 32K context with the 4096 batch: 31 fits without drafting; with one MTP draft use 33, since drafting needs about 1.1 GB of headroom:

```
--n-cpu-moe 33 --spec-type draft-mtp --spec-draft-n-max 1 --spec-draft-n-ubatch 512 --cpu-moe-draft
```

If it stops with an out-of-memory error at start or on a long prompt, raise N by 1 and try again. Measure with `quick.py`. The episode's results for every setting, including the ones that crashed, are in `run-1-llama-cpp-speed/README.md`.

## 5. Strata on the same files (ask first: 27 GB of disk)

Install Strata from https://huggingface.co/strata-engine/Qwen4-35B-A3B-Strata. Stop the llama.cpp server, then:

```bash
strata launch --model-path <folder with the two GGUF files> --family qwen4-35b-a3b --model ud-q4_k_xl \
  --data-dir <a folder with 27 GB free> --context 32k --vision off --thinking off --tune skip \
  --listen 127.0.0.1 --port 8001
```

The first start checks the files and writes 27 GB of prepared files. Do not add `--no-api-key` unless the person asks and the port is closed to everyone else: without a key, anyone who can reach the port can use the model and its file tools.

Run `quick.py` against it. The first long prompt after a start reads slowly while its kernels warm up (347 tokens a second in the episode), so run the long prompts twice and report the second.

For a coding agent, launch with `--context 128k --thinking on --effort high`. If a reply ends inside the model's thinking with no answer, add `"reasoning_close_retry": true` to Strata's installed settings file for the model and restart (`run-2-strata/README.md` shows the file before and after).

## 6. An agent job (optional)

With Qwen Code installed and its follow-up suggestions off (episode 5's skill, step 6):

```bash
MODEL=qwen4-35b-a3b-ud-q4_k_xl run-3-apps-on-strata/run-qwen.sh calculator
```

The episode's calculator took 3 min 47 s on Strata against 9 min 39 s on llama.cpp. Compare with `run-3-apps-on-strata/RESULTS.md`.

## 7. Report

One short table: the person's card, link width and memory, then reading and writing speed after each step, with the episode's figures beside each. Say which steps were skipped and why.
