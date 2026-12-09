#!/bin/bash
# One Ollama speed test: our own `ollama serve` on 127.0.0.1:11500 with its models on /mnt/scratch (the two Ollama
# servers already on the box are left alone), quick-ollama.py against it, power logged once a second, then our server
# stopped. Extra NAME=VALUE arguments become the server's environment.
# Usage: [OLLAMA_DIR=/mnt/scratch/ollama-0.40.21] ollama-test.sh <label> [OLLAMA_CONTEXT_LENGTH=32768 ...]
# (import.sh must have run once)
set -u
LABEL=$1; shift
cd $HOME/qwen4-bench/engines
export OLLAMA_HOST=127.0.0.1:11500 OLLAMA_MODELS=/mnt/scratch/ollama-models OLLAMA_NO_CLOUD=1
# OLLAMA_DIR picks an unpacked Ollama release (its bin/ollama) in place of the installed one
[ -n "${OLLAMA_DIR:-}" ] && export PATH=$OLLAMA_DIR/bin:$PATH
ollama --version 2>&1 | tail -1
for kv in "$@"; do export "$kv"; done
exec 9>>$HOME/gpu.lock; flock 9            # one job on the card at a time, as test.sh does
ollama serve > serve-ollama-$LABEL.log 2>&1 &
S=$!
for i in $(seq 1 30); do curl -s -m 2 http://$OLLAMA_HOST/api/version | grep -q version && break; sleep 1; done
$HOME/qwen4-bench/powerlog.sh engines-ollama-$LABEL & P=$!
python3 quick-ollama.py http://$OLLAMA_HOST $LABEL ../speed/long.txt
kill $P
kill $S; wait $S 2>/dev/null
