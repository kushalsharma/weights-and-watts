# Run 1: install Colibri on the 3060 box, and a first check (2 Dec 2026)

The commands as they were run on the box, in order. `serve.log` beside this file is the server's own log from the first check.

## What was on the box before

- Ubuntu 26.04.1, NVIDIA driver 595.99.02, RTX 3060 12 GB, i9-9900X.
- Present: `gcc`, `make`, `git`, `python3` 3.14.4, the Vulkan loader (`libvulkan.so.1`) and NVIDIA's Vulkan driver file.
- Not present: the CUDA toolkit (`nvcc`), `glslc`. Both need the admin password to install, so the prebuilt release was used. Its engines have Vulkan built in.

## Install

```bash
mkdir -p ~/colibri-dl && cd ~/colibri-dl
curl -fsSL -O https://github.com/JustVugg/colibri/releases/download/v2.2.0/colibri-v2.2.0-linux-x86_64.tar.gz
curl -fsSL -O https://github.com/JustVugg/colibri/releases/download/v2.2.0/SHA256SUMS.txt
sha256sum -c --ignore-missing SHA256SUMS.txt        # colibri-v2.2.0-linux-x86_64.tar.gz: OK
mkdir -p ~/colibri && tar xzf colibri-v2.2.0-linux-x86_64.tar.gz -C ~/colibri
cd ~/colibri
python3 coli info                                   # colibri v2.2.0
python3 setup_hw.py --json                          # sees the RTX 3060 through Vulkan, compute 8.6
```

The archive is 18 MB and unpacks to 44 MB.

## Point it at the model

```bash
M=/mnt/scratch/local-models/deepseek-v41-huihui
python3 coli import $M/DeepSeek-V4.1-Flash-1017-UD-IQ1_S-00001-of-00005.gguf
python3 coli doctor --model $M/DeepSeek-V4.1-Flash-1017-UD-IQ1_S.colibri
python3 coli plan   --model $M/DeepSeek-V4.1-Flash-1017-UD-IQ1_S.colibri
```

`coli import` took one second. It wrote a 5.5 MB folder beside the file (config, tokenizer, a pointer to the GGUF). Nothing was copied.

## Start it, ask, stop it

```bash
COLI_VULKAN=1 flock ~/gpu.lock python3 coli serve \
  --model $M/DeepSeek-V4.1-Flash-1017-UD-IQ1_S.colibri --auto-tier --host 127.0.0.1 --port 8000

curl -s http://127.0.0.1:8000/v1/models              # the model's name: deepseek-v4.1-flash-colibri
curl -s http://127.0.0.1:8000/v1/chat/completions -H 'Content-Type: application/json' \
  -d '{"model":"deepseek-v4.1-flash-colibri","messages":[{"role":"user","content":"In two sentences, what is a mixture-of-experts language model?"}],"max_tokens":96,"temperature":0}'

python3 coli stop --port 8000
```

`flock ~/gpu.lock` is this box's own rule for sharing the card. A viewer does not need it.

## What the first check gave

One answer each, so these are not the episode's numbers.

| | |
|---|---|
| Model loaded | 11.28 s, then 30.4 s filling the card with experts |
| On the card | the dense part of all 40 layers (5.42 GiB), and 622 experts (4.90 GiB) |
| In memory | 4,637 experts in 33.25 GiB, which the card reads over PCIe |
| Card memory | 10,518 MiB after loading, 11,324 MiB right after an answer, of 12,288 |
| Memory in use | 45 to 46 GiB of 53 |
| Question 1 (cold, 18 tokens in) | 86 tokens out, 62.8 s in all |
| Question 2 (streamed, 128 token limit) | first text after 6.9 s, then 118 pieces in 44.0 s: about 2.7 a second |

Question 2 was "Explain in one short paragraph why an NVMe SSD is faster than a hard disk." The pieces are the stream's chunks, counted as they arrived. They were not checked against the token count.
