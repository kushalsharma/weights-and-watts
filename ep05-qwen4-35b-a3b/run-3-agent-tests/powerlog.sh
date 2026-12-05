#!/bin/bash
# Logs the card's and the processor package's power once a second to ~/qwen4-bench/power/<name>.csv until killed.
# Columns: unix time, card watts, card MiB used, processor package energy counter (microjoules, wraps).
mkdir -p $HOME/qwen4-bench/power; OUT=$HOME/qwen4-bench/power/$1.csv
echo "t,card_w,card_mib,cpu_uj" > $OUT
while true; do
  read W M < <(nvidia-smi --query-gpu=power.draw,memory.used --format=csv,noheader,nounits | tr -d ',')
  echo "$(date +%s),$W,$M,$(cat /sys/class/powercap/intel-rapl:0/energy_uj)" >> $OUT
  sleep 1
done
