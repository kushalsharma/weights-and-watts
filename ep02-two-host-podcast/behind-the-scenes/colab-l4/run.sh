#!/bin/bash
# Episode 2's rented-card takes (trials 13 and 14) on a Colab L4, in a terminal on the runtime. Run from /content after
# copying this folder to /content/run, its requests/ to /content/in and your two voice clips to /content/refs (README).
#   bash run/run.sh setup        # audio.cpp + Drama 3 complete, and MOSS-TTSD's environment and weights, side by side
#   bash run/run.sh drama        # 13a to 13f, one audio.cpp server start per take
#   bash run/run.sh moss         # 14a to 14c
set -u
export HF_HOME=/content/hf HF_HUB_DISABLE_TELEMETRY=1
cd /content; mkdir -p out
case "${1:-}" in
  setup)
    nvidia-smi > out/nvidia-smi.txt 2>&1
    bash run/setup_drama.sh > out/setup_drama.log 2>&1 & P1=$!
    bash run/setup_moss.sh > out/setup_moss.log 2>&1 & P2=$!
    bash run/download_moss.sh > out/download_moss.log 2>&1 & P3=$!
    wait $P1 $P2 $P3; tail -n 2 out/setup_drama.log out/setup_moss.log out/download_moss.log ;;
  drama)
    for t in 13a-drama3-complete-plain 13b-drama3-complete-cleaned 13c-drama3-complete-one-piece \
             13d-drama3-complete-one-piece-conversational-clip 13e-drama3-complete-one-piece-emphasis \
             13f-drama3-complete-one-piece-emphasis-hooks; do
      python3 run/run_acpp.py in/$t.server.json $t in/$t.request.json > out/run_$t.log 2>&1; echo "$(date +%T) $t exit $?"
    done ;;
  moss)
    # The audio tokenizer stays on the processor (CODEC_ON_CPU=1): beside the bf16 model it doesn't fit the L4.
    export CODEC_ON_CPU=1
    /content/moss-venv/bin/python run/run_moss.py 14a-moss-full-plain in/14a-moss-full-plain.txt > out/run_14a.log 2>&1; echo "$(date +%T) 14a exit $?"
    /content/moss-venv/bin/python run/run_moss.py 14b-moss-full-cleaned in/14b-moss-full-cleaned.txt > out/run_14b.log 2>&1; echo "$(date +%T) 14b exit $?"
    MOSS_A=host-a-short /content/moss-venv/bin/python run/run_moss.py 14c-moss-full-cleaned-short-clip in/14b-moss-full-cleaned.txt > out/run_14c.log 2>&1; echo "$(date +%T) 14c exit $?" ;;
  *) echo "usage: bash run/run.sh setup | drama | moss"; exit 2 ;;
esac
