#!/bin/bash
# Qwen4-35B-A3B for Mume: the Unsloth guide's settings, 32K context, on the tailnet address.
L=$HOME/llama-b12977
export LD_LIBRARY_PATH=$L/cudart-llama-b12977-bin-ubuntu-cuda-12.8-x64:$L/llama-b12977
M=/mnt/scratch/local-models/qwen4-35b-a3b
exec flock $HOME/gpu.lock $L/llama-b12977/llama-server \
  -m $M/Qwen4-35B-A3B-UD-Q4_K_XL-00001-of-00002.gguf --mmproj $M/mmproj-F16.gguf \
  --load-mode mmap --lazy-mode on -ot per_layer_token_embd=CPU --cpu-moe \
  -c 32768 --jinja --reasoning-format deepseek --metrics --no-webui \
  --temp 1.0 --top-p 0.95 --top-k 20 --min-p 0.0 \
  --alias qwen4-35b-a3b --host 127.0.0.1 --port 8001
