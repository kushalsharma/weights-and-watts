#!/bin/bash
# One Strata speed test: `strata launch` at 32K with episode 6's flags plus the extra flags given here, quick-strata.py
# against it, power logged once a second, then that server stopped. The saved 128K profile is not touched; the Mac's
# `strata-box stop` must have freed port 8001 first, and `strata-box start` brings the 128K server back afterwards.
# VISION=on|gpu|cpu turns the picture reader on and adds the picture questions (vision-strata.py) after the speed prompts.
# CONTEXT=128k picks the context (default 32k); DEEP=1 adds run 06's 91K-token prompt; ALSO_THINK=1 adds the thinking prompts.
# Usage: [CONTEXT=128k] [DEEP=1] [ALSO_THINK=1] [VISION=on] [THINKING=on] [PROMPTS=think] [EFFORT=low] strata-test.sh <label> [--kv q4_0 | --mtp off | --set prefill=8192 ...]
set -u
LABEL=$1; shift
cd $HOME/qwen4-bench/engines
export PATH=$HOME/.local/bin:$PATH
URL=http://<your-box>:8001
STATE=$HOME/.local/state/strata/launch
ok() { curl -s -m 3 $URL/health | python3 -c 'import sys,json; sys.exit(0 if json.load(sys.stdin).get("loaded", True) else 1)' 2>/dev/null; }
if curl -s -m 3 -o /dev/null $URL/health; then echo "something already answers at $URL: stop it first"; exit 1; fi
# keep the 32K launch files as they were before run 07, once
if [ ! -d strata-state-before ]; then mkdir strata-state-before; cp -p $STATE/ud-q4_k_xl-32k*.json strata-state-before/; fi
exec 9>>$HOME/gpu.lock; flock 9            # one job on the card at a time
date '+%F %T launch'
T0=$(date +%s)
strata launch --model-path /mnt/scratch/local-models/qwen4-35b-a3b --family qwen4-35b-a3b --model ud-q4_k_xl \
  --data-dir /mnt/scratch/strata/data --context ${CONTEXT:-32k} --vision ${VISION:-off} --thinking ${THINKING:-off} --tune skip \
  --listen <your-box> --port 8001 --no-api-key --no-tui --restart --yes "$@" > launch-strata-$LABEL.log 2>&1
echo "launch exit $?"; grep -v '^\s*$' launch-strata-$LABEL.log | tail -6 | cut -c1-240
for i in $(seq 1 300); do ok && break; sleep 2; done
if ! ok; then echo "no server after 10 minutes"; strata launch --stop; exit 1; fi
echo "serving after $(( $(date +%s) - T0 )) s; card $(nvidia-smi --query-gpu=memory.used --format=csv,noheader)"
$HOME/qwen4-bench/powerlog.sh engines-strata-$LABEL & P=$!
python3 quick-strata.py $URL $LABEL ../speed/long.txt
[ -n "${DEEP:-}" ] && PROMPTS=deep DEEP_FILE=../speed/prompt-deep-100k.txt python3 quick-strata.py $URL $LABEL-deep ../speed/long.txt | cut -c1-700
[ -n "${ALSO_THINK:-}" ] && PROMPTS=think python3 quick-strata.py $URL $LABEL-think ../speed/long.txt
[ "${VISION:-off}" != off ] && { echo "card before pictures: $(nvidia-smi --query-gpu=memory.used --format=csv,noheader)"; python3 vision-strata.py $URL $LABEL vision; BUILD=1 python3 vision-strata.py $URL $LABEL-build vision; }
kill $P
echo "card after: $(nvidia-smi --query-gpu=memory.used --format=csv,noheader)"
LOG=$(ls -t $STATE/*.engine.log | head -1); cp "$LOG" serve-strata-$LABEL.log; echo "engine log: $LOG"
date '+%F %T stop'
strata launch --stop 2>&1 | tail -3
sleep 2
curl -s -m 3 -o /dev/null $URL/health && echo "STILL ANSWERING at $URL" || echo "stopped"
