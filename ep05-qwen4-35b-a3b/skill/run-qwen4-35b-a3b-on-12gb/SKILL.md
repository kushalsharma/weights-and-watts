---
name: run-qwen4-35b-a3b-on-12gb
description: Set up and test Qwen4-35B-A3B (Unsloth's 4-bit GGUF) with llama.cpp on a Linux box with a 12 GB NVIDIA card, the way Weights & Watts episode 5 did. Checks the machine, downloads the model and llama.cpp, starts the server with the experts split between memory and the card, measures speed and power, and can run the episode's agent jobs in Qwen Code. Use when someone wants to run Qwen4-35B-A3B locally on a small card, or to repeat the episode's numbers.
---

# Run Qwen4-35B-A3B on a 12 GB card

This follows episode 5 of Weights & Watts. The records, scripts and numbers it refers to are in the same repository:
https://github.com/kushalsharma/weights-and-watts/tree/main/ep05-qwen4-35b-a3b. Read that README first.

What the episode measured on an RTX 3060 (12 GB), an i9-9900X and 57 GB of memory: 25 tokens a second with every expert in memory, 31 with the experts of 10 layers on the card, about 2 minutes before a coding agent's first word (its opening prompt is about 13,400 tokens, read at about 115 a second).

## Ground rules

- Ask the person before anything that downloads more than 1 GB, needs the admin password, or installs system packages. Say the size.
- Do not change the driver, the system's settings or other people's services. Work in a folder the person names.
- Report what happened, with the numbers as measured. If a step fails, show the error and stop; do not work around it silently.
- These are one box's numbers, one run each. Present the person's own numbers beside them, not as a verdict.

## 1. Check the machine

Run and show the results:

```bash
nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv
free -g
nproc
df -h <the folder for the model>
```

Needed: an NVIDIA card with its driver working, about 40 GB free on a fast disk, and memory for the experts. The episode's box had 12 GB on the card and 57 GB of memory; with less memory it may not load, and that was not tested. With more card memory, more experts can go on the card (step 4).

## 2. Download the model (36 GB, ask first)

From https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF, the `UD-Q4_K_XL` build:

- `UD-Q4_K_XL/Qwen4-35B-A3B-UD-Q4_K_XL-00001-of-00002.gguf` (24.7 GB, the model)
- `UD-Q4_K_XL/Qwen4-35B-A3B-UD-Q4_K_XL-00002-of-00002.gguf` (11.5 GB, the engram table)

`run-1-setup/download.sh` with `pdl.py` beside it fetches them in parallel and resumes. Then compare with `run-1-setup/model-files.sha256`:

```bash
sha256sum -c model-files.sha256 --ignore-missing
```

A mismatch means Unsloth has updated the files since 4 December 2026. Tell the person; it is not an error, but their numbers may differ for that reason.

## 3. Download llama.cpp b12977 (ask first)

From https://github.com/ggml-org/llama.cpp/releases/tag/b12977, unpack both into `~/llama-b12977/`:

- `llama-b12977-bin-ubuntu-cuda-12.8-x64.tar.gz`
- `cudart-llama-b12977-bin-ubuntu-cuda-12.8-x64.tar.gz`

A newer build may also work, but the numbers were taken with this one.

## 4. Start the server

Start from `run-1-setup/serve-agent.sh`. Change `M=` to the model folder and remove `flock $HOME/gpu.lock` (that was the episode box's rule for sharing the card). The settings that matter:

- `--load-mode mmap --lazy-mode on -ot per_layer_token_embd=CPU`: the engram stays on the disk and is read as needed. It cost nothing in speed against loading it into memory.
- `--cpu-moe` keeps every expert in memory. `--n-cpu-moe N` keeps the experts of N layers in memory and puts the other `40 - N` layers' experts on the card. On 12 GB: `--n-cpu-moe 30` at 32K context (9.6 GB on the card), `--n-cpu-moe 32` at 128K. If the server stops with "unable to allocate CUDA0 buffer", raise N by 2 and try again.
- `--parallel 1 --jinja --reasoning-format deepseek` and Qwen's thinking sampling: `--temp 1.0 --top-p 0.95 --top-k 20 --min-p 0.0`.

Check it answers:

```bash
curl -s http://127.0.0.1:8001/v1/chat/completions -H 'Content-Type: application/json' \
  -d '{"model":"qwen4-35b-a3b","messages":[{"role":"user","content":"Say hello in five words."}]}'
```

Show the person `nvidia-smi`'s memory use once it is up.

## 5. Measure speed and power

`run-2-load-speed-power/bench.py` starts the server itself under one setting, asks nine prompts in three passes and samples the box once a second. Change `LLAMA`, `M` and `DISK` (the disk's name in `/proc/diskstats`, such as `nvme0n1`) at its top, stop the server from step 4, then:

```bash
python3 bench.py gpu-experts ./my-run
```

Its power figures need read access to `/sys/class/powercap/intel-rapl:0/energy_uj`, which is usually root only. If it cannot read it, say so and report the card's power only; do not change permissions without asking.

Show `./my-run/results.json`'s writing speed, time to ready, card memory and power beside the episode's table (`run-2-load-speed-power/README.md`).

## 6. An agent job (optional)

Install Qwen Code (`npm install -g @qwen-code/qwen-code`), then switch its follow-up suggestions off, or each answer triggers extra requests that make a one-request server re-read the whole conversation (this cost the episode 6.5 minutes on one job). In `~/.qwen/settings.json`:

```json
{ "ui": { "enableFollowupSuggestions": false } }
```

Start `serve-agent.sh` with `EXPERTS="--n-cpu-moe 32"` (128K context), then run `run-3-agent-tests/run-qwen.sh calculator` (other jobs: `game`, `puzzle`, `bugfix`, `golf`). It reads the prompt from `prompts/`, works in a new folder under `work/`, and logs every request. Approval mode is `yolo`, so it runs in that folder only; tell the person before starting.

Expect about 2 minutes before the first word, then about 24 tokens a second. The episode's calculator took 9 min 39 s; mini golf took an hour.

`summarise.py logs/qwen-code-<job>-api` totals the requests and tokens. Compare with `run-3-agent-tests/RESULTS.md`.

## 7. Report

Give the person one short table: their card and memory, the setting, time to ready, writing speed, card memory used, power if read, and the episode's figures beside each. Say what was not run.
