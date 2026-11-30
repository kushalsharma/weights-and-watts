#!/bin/bash
set -x
export HF_HOME=/content/hf HF_HUB_DISABLE_TELEMETRY=1
pip install -q -U "huggingface_hub[hf_xet]" >/dev/null 2>&1
hf download OpenMOSS-Team/MOSS-TTSD-v1.0 && hf download OpenMOSS-Team/MOSS-Audio-Tokenizer
echo "MOSS-DL-DONE $?"
ls /content/hf/hub/*/snapshots/; du -sh /content/hf/hub/*
