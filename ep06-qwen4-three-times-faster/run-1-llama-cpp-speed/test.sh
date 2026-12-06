#!/bin/bash
# One speed test: llama-server with serve-mume.sh's settings plus the extra flags given, quick.py against it,
# power logged once a second, then the server stopped. Usage: test.sh <label> [extra llama-server flags...]
set -u
LABEL=$1; shift
L=$HOME/llama-b12977
export LD_LIBRARY_PATH=$L/cudart-llama-b12977-bin-ubuntu-cuda-12.8-x64:$L/llama-b12977
M=/mnt/scratch/local-models/qwen4-35b-a3b
cd $HOME/qwen4-bench/speed
pkill -f "^$L/llama-b12977/llama-server" ; sleep 3
flock $HOME/gpu.lock $L/llama-b12977/llama-server \
  -m $M/Qwen4-35B-A3B-UD-Q4_K_XL-00001-of-00002.gguf --mmproj $M/mmproj-F16.gguf \
  --load-mode mmap --lazy-mode on -ot per_layer_token_embd=CPU --cpu-moe \
  -c 32768 --jinja --reasoning-format deepseek --metrics --no-webui \
  --temp 1.0 --top-p 0.95 --top-k 20 --min-p 0.0 \
  --alias qwen4-35b-a3b --host 127.0.0.1 --port 8001 "$@" > serve-$LABEL.log 2>&1 &
for i in $(seq 1 120); do curl -s -m 2 http://127.0.0.1:8001/health | grep -q ok && break; sleep 2; done
$HOME/qwen4-bench/powerlog.sh speed-$LABEL & P=$!
python3 quick.py http://127.0.0.1:8001 $LABEL long.txt
kill $P
pkill -f "^$L/llama-b12977/llama-server"; sleep 2
