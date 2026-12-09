#!/bin/bash
# Puts the UD-Q4_K_XL file we already have into our own Ollama store on /mnt/scratch as `qwen4-ud-q4kxl`.
# Nothing is downloaded. Usage: import.sh <gguf> [<second part> ...]   (one FROM line per part)
set -u
cd $HOME/qwen4-bench/engines
export OLLAMA_HOST=127.0.0.1:11500 OLLAMA_MODELS=/mnt/scratch/ollama-models OLLAMA_NO_CLOUD=1
mkdir -p $OLLAMA_MODELS
ollama serve > serve-ollama-import.log 2>&1 &
S=$!
for i in $(seq 1 30); do curl -s -m 2 http://$OLLAMA_HOST/api/version | grep -q version && break; sleep 1; done
printf 'FROM %s\n' "$@" > Modelfile; cat Modelfile
date +%T; ollama create qwen4-ud-q4kxl -f Modelfile 2>&1 | tr '\r' '\n' | grep -v -E "^\s*$" | tail -15; echo "create exit ${PIPESTATUS[0]}"; date +%T
ollama list
ollama show qwen4-ud-q4kxl 2>&1 | head -40
kill $S; wait $S 2>/dev/null
