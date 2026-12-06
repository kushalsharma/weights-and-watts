#!/bin/bash
# One test's server, run in the foreground so it can be watched: prints the full command, then runs
# llama-server with serve-mume.sh's settings plus the extra flags given, log shown and saved.
# Ctrl-C stops it. Usage: [BUILD=b13024] serve-test.sh <label> [extra llama-server flags...]
# BUILD picks the llama.cpp release (default b12977, the one Mume uses); BIN/LIB override the folders.
set -u
LABEL=$1; shift
BUILD=${BUILD:-b12977}
if [ "$BUILD" = ik ]; then
  # ik_llama.cpp, built from source in /mnt/scratch/ik_llama.cpp (no --load-mode, --lazy-mode or --no-webui there)
  BIN=${BIN:-/mnt/scratch/ik_llama.cpp/build/bin}; LIB=${LIB:-$BIN}
elif [ "$BUILD" = b12977 ]; then
  BIN=${BIN:-$HOME/llama-b12977/llama-b12977}; LIB=${LIB:-$HOME/llama-b12977/cudart-llama-b12977-bin-ubuntu-cuda-12.8-x64}
else
  R=/mnt/scratch/llama-$BUILD
  BIN=${BIN:-$R/llama-$BUILD-bin-ubuntu-cuda-12.8-x64/llama-$BUILD}
  LIB=${LIB:-$R/cudart-llama-$BUILD-bin-ubuntu-cuda-12.8-x64/cudart-llama-$BUILD-bin-ubuntu-cuda-12.8-x64}
fi
export LD_LIBRARY_PATH=$LIB:$BIN
M=/mnt/scratch/local-models/qwen4-35b-a3b
cd $HOME/qwen4-bench/speed
if pgrep -x llama-server > /dev/null; then
  echo "Stopping the running llama-server..."; pkill -x llama-server; sleep 3
fi
CMD=(llama-server
  -m $M/Qwen4-35B-A3B-UD-Q4_K_XL-00001-of-00002.gguf --mmproj $M/mmproj-F16.gguf
  -ot per_layer_token_embd=CPU --cpu-moe
  -c 32768 --jinja --reasoning-format deepseek --metrics
  --temp 1.0 --top-p 0.95 --top-k 20 --min-p 0.0
  --alias qwen4-35b-a3b --host 127.0.0.1 --port 8001 "$@")
[ "$BUILD" = ik ] || CMD+=(--load-mode mmap --lazy-mode on --no-webui)
# --n-cpu-moe N replaces --cpu-moe (all experts on the processor) rather than being added to it.
if [[ " $* " == *" --n-cpu-moe "* ]]; then
  NEW=(); for a in "${CMD[@]}"; do [[ "$a" == "--cpu-moe" ]] || NEW+=("$a"); done; CMD=("${NEW[@]}")
fi
echo
echo "=== Test: $LABEL  ($(date '+%d %b %H:%M'))"
echo "=== Extra flags: ${*:-none}"
echo "=== Card link: $(nvidia-smi --query-gpu=pcie.link.width.max --format=csv,noheader)x max, model UD-Q4_K_XL, build $BUILD ($BIN)"
echo "=== Command:"
echo "${CMD[*]}" | fold -s -w 110 | sed 's/^/    /'
echo
$HOME/qwen4-bench/powerlog.sh ui-$LABEL 2>/dev/null & P=$!
trap "kill $P 2>/dev/null" EXIT
flock $HOME/gpu.lock "$BIN/${CMD[0]}" "${CMD[@]:1}" 2>&1 | tee serve-ui-$LABEL.log | grep --line-buffered -vE "^(srv  update_slots|slot update_slots|load_tensors|llama_model_loader|print_info|llama_context|llama_kv|load:|common_|graph_reserve|sched_reserve)"
