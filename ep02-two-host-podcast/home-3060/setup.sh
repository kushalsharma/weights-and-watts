#!/bin/bash
# Gets what episode 2's takes at home ran on, into this folder, hash-checked:
# - audio.cpp v0.9.6, the official release: its Ubuntu CUDA 12.8 server binary (the build the release names "colab",
#   which is the one our machine ran too) and its CUDA runtime package, into audiocpp/
# - Drama 3 small, drama3-small-IQ3_XXS.gguf from pentacoxian-dev/drama3-small-GGUF at the revision we ran, with its
#   LICENSE, NOTICE, README.md and silence_codes.json, into models/
# The same downloads our machine ran, with its folders made this folder's.
#   bash setup.sh
set -euo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
mkdir -p "$D/audiocpp/bin" "$D/audiocpp/lib" "$D/models"

if [ -z "$(find "$D/audiocpp/bin" -name audiocpp_server -type f 2>/dev/null)" ]; then
  cd "$D/audiocpp"
  b=https://github.com/0xShug0/audio.cpp/releases/download/v0.9.6
  curl -fsSL -C - --retry 5 -o bin.tar.gz $b/audio-v0.9.6-bin-ubuntu-x64-cuda12.8-colab.tar.gz
  curl -fsSL -C - --retry 5 -o cudart.tar.gz $b/audio-v0.9.6-cudart-ubuntu-x64-cuda12.8.tar.gz
  sha256sum -c <<SUMS
0cd6629b4e328a21bcf4a2359fe7ed615e1dc562073d01c8723c45cb7b724ffe  bin.tar.gz
5a1ce16249114ef8d15ba3871fe5c7e1935354f21577e8a01de1a2286c026320  cudart.tar.gz
SUMS
  tar xzf bin.tar.gz -C bin && tar xzf cudart.tar.gz -C lib && rm bin.tar.gz cudart.tar.gz
fi

cd "$D/models"
rev=4a3078e885344bb9b24d511cec389d2726854d15
for f in drama3-small-IQ3_XXS.gguf LICENSE NOTICE silence_codes.json README.md; do
  curl -fL -C - --retry 5 -o $f "https://huggingface.co/pentacoxian-dev/drama3-small-GGUF/resolve/$rev/$f"
done
echo "97d773973d756141a65432b08de76fd4bedbb44e8b98805755130e02d7fe2561  drama3-small-IQ3_XXS.gguf" | sha256sum -c
du -sh "$D/audiocpp" "$D/models"
echo "Next: put your two voice clips in $D/refs/ (see GUIDE.md), then  bash run.sh takes/one-line-a-piece-emphasis"
