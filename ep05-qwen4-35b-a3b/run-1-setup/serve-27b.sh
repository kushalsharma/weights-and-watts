#!/bin/bash
# Huihui-Qwen3.8-27B-abliterated, UD-Q2_K_XL (10.0 GB), the file Ollama already holds, served by the same llama.cpp
# build and settings as Qwen4-35B-A3B so the agents see the same server. Dense: every layer on the card when it fits.
# The KV cache is q8_0 to leave room for agent-sized context. NGL and CTX can be lowered if the card runs out.
L=$HOME/llama-b12977
export LD_LIBRARY_PATH=$L/cudart-llama-b12977-bin-ubuntu-cuda-12.8-x64:$L/llama-b12977
B=$HOME/ollama-models/blobs
NGL=${NGL:-99}
CTX=${CTX:-65536}
exec flock $HOME/gpu.lock $L/llama-b12977/llama-server \
  -m $B/sha256-3715d3c31491d706c164445246d31f7ac59822a735d3ae53560b826e248b0e73 \
  -ngl $NGL -c $CTX -ctk q8_0 -ctv q8_0 -fa on --parallel 1 \
  --jinja --reasoning-format deepseek --metrics --no-webui \
  --temp 1.0 --top-p 0.95 --top-k 20 --min-p 0.0 --presence-penalty 0.0 \
  --alias qwen3.8-27b --host 127.0.0.1 --port 8001
