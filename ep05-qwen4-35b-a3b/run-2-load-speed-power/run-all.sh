#!/bin/bash
# Runs bench.py for each setting in turn, one after another, into ~/qwen4-bench/runs/<setting>.
cd $HOME/qwen4-bench
for s in unsloth unsloth-mtp engram-in-ram gpu-experts; do
  echo "$(date +%T) start $s" >> run-all.log
  python3 bench.py $s runs/$s >> run-all.log 2>&1
  echo "$(date +%T) end $s exit $?" >> run-all.log
done
echo "$(date +%T) ALL DONE" >> run-all.log
