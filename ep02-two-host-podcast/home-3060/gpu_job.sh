#!/bin/bash
# Runs one command that uses the graphics card, under a lock, and reads the card's memory while it runs.
#   gpu_job.sh <name> <command> [args...]
# - takes gpu.lock (in this folder, or GPU_LOCK) with flock, so it never runs beside another locked job
# - refuses to start if something else already holds more than 1.5 GB of the card
# - samples the card's used memory once a second while the command runs
# Writes <name>.smi.json (memory before, peak, peak minus before, wall seconds)
# and <name>.log next to where it is called from.
# As episode 2's takes at home ran it; the lock file was in the home folder, and is in this folder here.
set -uo pipefail
name="$1"; shift
exec 9>"${GPU_LOCK:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/gpu.lock}"
flock 9
used() { nvidia-smi --query-gpu=memory.used --format=csv,noheader,nounits | head -1 | tr -d ' '; }
before=$(used)
if [ "$before" -gt 1500 ]; then
  echo "card busy: ${before} MiB already in use, not starting" | tee "$name.log"
  exit 75
fi
samples="$name.smi.txt"
( while :; do used; sleep 1; done ) > "$samples" &
sampler=$!
start=$(date +%s.%N)
"$@" > "$name.log" 2>&1
code=$?
end=$(date +%s.%N)
kill "$sampler" 2>/dev/null; wait "$sampler" 2>/dev/null
peak=$(sort -n "$samples" | tail -1)
python3 - "$name" "$before" "${peak:-0}" "$start" "$end" "$code" <<'EOF'
import json, sys
name, before, peak, start, end, code = sys.argv[1:]
json.dump({"card_mb_before": int(before), "card_mb_peak": int(peak),
           "card_mb_peak_minus_before": int(peak) - int(before),
           "wall_seconds": round(float(end) - float(start), 1),
           "exit_code": int(code)}, open(name + ".smi.json", "w"), indent=1)
EOF
cat "$name.smi.json"
exit "$code"
