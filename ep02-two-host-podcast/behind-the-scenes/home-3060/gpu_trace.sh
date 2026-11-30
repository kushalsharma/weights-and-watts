#!/bin/bash
# Runs one card job under ~/gpu.lock, with a trace of the card.
#   gpu_trace.sh <name> <command> [args...]
# - takes ~/gpu.lock with flock; refuses to start if the card already holds more than 1,500 MiB
# - samples nvidia-smi every 0.5 s: time, memory used, GPU utilisation, power draw -> <name>.trace.csv
# - runs the command under /usr/bin/time -v (system memory peak of the process) -> <name>.time.txt
# Writes <name>.smi.json (memory before/peak, power average/peak, watt-hours, wall seconds) and <name>.log.
set -uo pipefail
name="$1"; shift
exec 9>"$HOME/gpu.lock"
flock 9
used() { nvidia-smi --query-gpu=memory.used --format=csv,noheader,nounits | head -1 | tr -d ' '; }
before=$(used)
if [ "$before" -gt 1500 ]; then
  echo "card busy: ${before} MiB already in use, not starting" | tee "$name.log"
  exit 75
fi
trace="$name.trace.csv"
echo "t_s,mem_used_mib,util_gpu_pct,power_w" > "$trace"
t0=$(date +%s.%N)
( while :; do
    v=$(nvidia-smi --query-gpu=memory.used,utilization.gpu,power.draw --format=csv,noheader,nounits | head -1 | tr -d ' ')
    printf '%.1f,%s\n' "$(echo "$(date +%s.%N) - $t0" | bc)" "$v"
    sleep 0.5
  done ) >> "$trace" &
sampler=$!
start=$(date +%s.%N)
/usr/bin/time -v -o "$name.time.txt" "$@" > "$name.log" 2>&1
code=$?
end=$(date +%s.%N)
sleep 1; kill "$sampler" 2>/dev/null; wait "$sampler" 2>/dev/null
python3 - "$name" "$before" "$start" "$end" "$code" <<'PY'
import csv, json, re, sys
name, before, start, end, code = sys.argv[1:]
rows = [r for r in csv.DictReader(open(name + ".trace.csv")) if r["mem_used_mib"].isdigit()]
mem = [int(r["mem_used_mib"]) for r in rows]
def f(x):
    try: return float(x)
    except ValueError: return None
pw = [(float(r["t_s"]), f(r["power_w"])) for r in rows if f(r["power_w"]) is not None]
wh = sum((t2 - t1) * p1 for (t1, p1), (t2, _) in zip(pw, pw[1:])) / 3600 if len(pw) > 1 else None
rss = None
try:
    m = re.search(r"Maximum resident set size \(kbytes\): (\d+)", open(name + ".time.txt").read())
    rss = round(int(m.group(1)) / 1024) if m else None
except OSError:
    pass
out = {"card_mb_before": int(before), "card_mb_peak": max(mem) if mem else None,
       "card_mb_peak_minus_before": (max(mem) - int(before)) if mem else None,
       "power_w_avg": round(sum(p for _, p in pw) / len(pw), 1) if pw else None,
       "power_w_peak": max(p for _, p in pw) if pw else None,
       "energy_wh": round(wh, 2) if wh is not None else None,
       "system_rss_peak_mb": rss,
       "wall_seconds": round(float(end) - float(start), 1), "exit_code": int(code)}
json.dump(out, open(name + ".smi.json", "w"), indent=1)
print(json.dumps(out))
PY
exit "$code"
