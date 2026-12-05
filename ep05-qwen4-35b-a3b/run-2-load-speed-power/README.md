# Run 02: load, speed, memory and power (4 Dec 2026, 16:55 to 17:11)

Qwen4-35B-A3B, Unsloth UD-Q4_K_XL (24.7 GB model file + 11.5 GB engram file), llama.cpp b12977 (official CUDA 12.8 build), i9 box with the RTX 3060 12 GB and 57 GB of memory (53 GiB). `bench.py <setting> <folder>`, run four times by `run-all.sh` on the box. The records of each setting are in `results/`. Episode 4's prompts (short, story, code), three passes (cold, same again, new prompts), thinking off, temperature 0, 32K context. Power is from the parts (nvidia-smi for the card, RAPL for the processor package), not the wall.

Unsloth's own command does not fit a 12 GB card ("unable to allocate CUDA0 buffer"), so every setting keeps the experts in system RAM with `--cpu-moe`, except `gpu-experts`, which puts the experts of the first 10 layers on the card (`--n-cpu-moe 30`).

| Setting | Ready | On the card | Writing speed (story, code) | Card | Processor | Wh per 1,000 tokens (card + processor) | Engine RAM |
|---|---|---|---|---|---|---|---|
| unsloth (engram on SSD) | 3.4 s | 4.1 GB | 25.0 t/s | 54 W | 82 W | 1.64 | 24.9 GiB |
| unsloth + MTP (2 drafts) | 3.7 s | 4.5 GB | 25.7 t/s (22.4 to 29.3) | 52 W | 87 W | 1.66 | 25.2 GiB |
| engram in RAM | 8.9 s | 4.1 GB | 25.1 t/s | 55 W | 82 W | 1.64 | 35.5 GiB |
| gpu-experts (10 layers) | 5.0 s | 9.6 GB | 30.9 t/s | 74 W | 82 W | 1.50 | 26.6 GiB |

What it says:

- Ready in 3 to 5 seconds, because the files are memory-mapped and were already in the page cache. "Cold" here is not a true cold start: emptying the cache needs sudo on the box.
- The engram table on the SSD costs nothing against having it in RAM (25.0 against 25.1 t/s); loading it into RAM adds 11 GB of RAM use and 5 seconds of loading (11.2 GB read at 1.6 GB/s).
- MTP on this box is about even: faster on some answers, slower on others, 25.7 t/s on average against 25.0.
- Using the card's spare memory for experts is the real gain: +24% (30.9 t/s), 1.50 Wh per 1,000 tokens. The next thing to try is Unsloth's `--moe-cache-mib`, which they say roughly doubles decode.
- Prefill numbers here (about 37 t/s) are on prompts of 30 to 100 tokens, so they mean little. The agent tests will show prefill on long prompts.

Records per setting in `results/<setting>/`: `results.json`, `samples.csv`, `serve.log`, `progress.log`, `answers/`.
