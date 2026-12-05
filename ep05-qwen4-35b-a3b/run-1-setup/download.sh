#!/bin/bash
# Qwen4-35B-A3B, Unsloth UD-Q4_K_XL GGUF (model + engram) and the vision projector. Parallel, resumable.
set -e
cd "$(dirname "$0")"
base=https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF/resolve/main
for f in UD-Q4_K_XL/Qwen4-35B-A3B-UD-Q4_K_XL-00001-of-00002.gguf UD-Q4_K_XL/Qwen4-35B-A3B-UD-Q4_K_XL-00002-of-00002.gguf mmproj-F16.gguf; do
  python3 pdl.py "$base/$f" "$(basename "$f")" 12
done
echo "$(date -Is) ALL DONE"
