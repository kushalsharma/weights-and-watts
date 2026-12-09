#!/bin/bash
# Waits until a Qwen Code agent run has finished: its event log has not been written for 40 s and the card on the box
# has been under 35 W for four checks ten seconds apart. Gives up after 45 minutes. Usage: wait-job.sh <jsonl log>
L=$1; T0=$(date +%s); idle=0
until [ -f "$L" ]; do sleep 2; [ $(( $(date +%s) - T0 )) -gt 120 ] && { echo "no log after 2 minutes"; exit 1; }; done
while [ $idle -lt 4 ]; do
  sleep 10
  age=$(( $(date +%s) - $(stat -f %m "$L") ))
  w=$(ssh -o ConnectTimeout=5 <your-box> nvidia-smi --query-gpu=power.draw --format=csv,noheader,nounits 2>/dev/null | cut -d. -f1)
  if [ "$age" -gt 40 ] && [ "${w:-999}" -lt 35 ]; then idle=$((idle+1)); else idle=0; fi
  [ $(( $(date +%s) - T0 )) -gt 2700 ] && { echo "gave up after 45 minutes (log age $age s, card $w W)"; exit 2; }
done
echo "finished: last log write $(date -r $(stat -f %m "$L") '+%H:%M:%S'), waited $(( $(date +%s) - T0 )) s"
