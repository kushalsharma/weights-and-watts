#!/bin/bash
# One engine serving Qwen4-35B-A3B for the calculator agent job, on <your-box>:8001, 64K context, thinking on,
# each at the best setting found for it. It runs in the background; `stop` ends it. One engine at a time.
# The job's context reaches about 31K tokens and Qwen Code asks for up to 32,768 new tokens, so 32K is too small.
# Usage: agent-engine.sh start <llama|ollama|strata> <label> [extra flags]     agent-engine.sh stop <llama|ollama|strata>
#   llama:  NCPUMOE=36 (expert layers kept on the processor)     strata: EFFORT=high|low
set -u
DO=$1; E=$2
cd $HOME/qwen4-bench/engines
export PATH=$HOME/.local/bin:$PATH
ADDR=<your-box>:8001; URL=http://$ADDR
M=/mnt/scratch/local-models/qwen4-35b-a3b
if [ "$DO" = stop ]; then
  case $E in
    # the pid file holds flock's pid, which does not pass the signal on: stop whatever listens on our address
    llama|ollama) P=$(ss -ltnp 2>/dev/null | grep "$ADDR" | grep -o "pid=[0-9]*" | cut -d= -f2 | head -1)
                  [ -n "$P" ] && kill $P; rm -f agent-$E.pid; sleep 4 ;;
    strata) strata launch --stop 2>&1 | tail -1; sleep 2 ;;
  esac
  curl -s -m 3 -o /dev/null $URL/ && echo "STILL ANSWERING at $URL" || echo "stopped; card $(nvidia-smi --query-gpu=memory.used --format=csv,noheader)"
  exit 0
fi
LABEL=$3; shift 3
if curl -s -m 3 -o /dev/null $URL/; then echo "something already answers at $URL: stop it first"; exit 1; fi
LOG=serve-agent-$E-$LABEL.log
T0=$(date +%s)
case $E in
  llama)
    R=/mnt/scratch/llama-b13024; BIN=$R/llama-b13024-bin-ubuntu-cuda-12.8-x64/llama-b13024
    export LD_LIBRARY_PATH=$R/cudart-llama-b13024-bin-ubuntu-cuda-12.8-x64/cudart-llama-b13024-bin-ubuntu-cuda-12.8-x64:$BIN
    nohup flock $HOME/gpu.lock $BIN/llama-server -m $M/Qwen4-35B-A3B-UD-Q4_K_XL-00001-of-00002.gguf \
      --load-mode mmap --lazy-mode on -ot per_layer_token_embd=CPU --n-cpu-moe ${NCPUMOE:-36} \
      -c 65536 -ub 4096 -b 4096 --parallel 1 --jinja --reasoning-format deepseek --metrics --no-webui \
      --spec-type draft-mtp --spec-draft-n-max 1 --spec-draft-n-ubatch 512 --cpu-moe-draft \
      --temp 1.0 --top-p 0.95 --top-k 20 --min-p 0.0 --presence-penalty 0.0 \
      --alias qwen4-35b-a3b --host <your-box> --port 8001 "$@" > $LOG 2>&1 < /dev/null &
    echo $! > agent-llama.pid
    for i in $(seq 1 150); do curl -s -m 2 $URL/health | grep -q '"ok"' && break; kill -0 $(cat agent-llama.pid) 2>/dev/null || break; sleep 2; done
    curl -s -m 2 $URL/health | grep -q '"ok"' || { echo "did not start:"; tail -5 $LOG | cut -c1-300; exit 1; } ;;
  ollama)
    export OLLAMA_HOST=$ADDR OLLAMA_MODELS=/mnt/scratch/ollama-models OLLAMA_NO_CLOUD=1 OLLAMA_KEEP_ALIVE=-1
    export PATH=/mnt/scratch/ollama-0.40.21/bin:$PATH
    for kv in "$@"; do export "$kv"; done
    nohup flock $HOME/gpu.lock ollama serve > $LOG 2>&1 < /dev/null &
    echo $! > agent-ollama.pid
    for i in $(seq 1 30); do curl -s -m 2 $URL/api/version | grep -q version && break; sleep 1; done
    # our imported file with the agent's settings on top: 64K context, 4,096 batch, Qwen's thinking-mode sampling
    printf 'FROM qwen4-ud-q4kxl\nPARAMETER num_ctx 65536\nPARAMETER num_batch 4096\nPARAMETER temperature 1.0\nPARAMETER top_p 0.95\nPARAMETER top_k 20\n' > Modelfile.agent
    ollama create qwen4-agent -f Modelfile.agent 2>&1 | tail -1
    curl -s -m 600 $URL/api/generate -d '{"model":"qwen4-agent","keep_alive":-1}' > /dev/null
    ollama ps ;;
  strata)
    strata launch --model-path $M --family qwen4-35b-a3b --model ud-q4_k_xl --data-dir /mnt/scratch/strata/data \
      --context 64k --vision off --thinking on --effort ${EFFORT:-high} --mtp on --tune skip \
      --listen <your-box> --port 8001 --no-api-key --no-tui --restart --yes "$@" > $LOG 2>&1
    for i in $(seq 1 300); do curl -s -m 3 $URL/health | python3 -c 'import sys,json; sys.exit(0 if json.load(sys.stdin).get("loaded", True) else 1)' 2>/dev/null && break; sleep 2; done
    curl -s -m 3 $URL/health | cut -c1-300; echo ;;
esac
echo "$E serving after $(( $(date +%s) - T0 )) s; card $(nvidia-smi --query-gpu=memory.used --format=csv,noheader); $(date '+%F %T')"
