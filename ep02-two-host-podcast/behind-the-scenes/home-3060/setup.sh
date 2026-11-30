#!/bin/bash
# Gets what episode 2's card runs at home used, in this folder: the audio.cpp v0.9.6 release (its Ubuntu CUDA 12.8
# server binary and CUDA runtime package), Drama 3 small and MOSS-TTSD q4_k at the revisions we ran, all hash-checked.
#   bash setup.sh            # audio.cpp and both models
#   bash setup.sh drama3     # audio.cpp and Drama 3 small only
set -euo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
want="${1:-all}"
mkdir -p "$D/audiocpp/bin" "$D/audiocpp/lib" "$D/models"

if [ ! -x "$D/audiocpp/bin/audiocpp_server" ] && [ -z "$(find "$D/audiocpp/bin" -name audiocpp_server 2>/dev/null)" ]; then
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
if [ "$want" = all ] || [ "$want" = drama3 ]; then
  # Drama 3 small: pentacoxian-dev/drama3-small-GGUF, a community build of fishaudio/drama-3
  rev=4a3078e885344bb9b24d511cec389d2726854d15
  curl -fL -C - --retry 5 -o drama3-small-IQ3_XXS.gguf "https://huggingface.co/pentacoxian-dev/drama3-small-GGUF/resolve/$rev/drama3-small-IQ3_XXS.gguf"
  echo "97d773973d756141a65432b08de76fd4bedbb44e8b98805755130e02d7fe2561  drama3-small-IQ3_XXS.gguf" | sha256sum -c
fi
if [ "$want" = all ] || [ "$want" = moss ]; then
  # MOSS-TTSD q4_k: christopherthompson81/MOSS-TTSD-GGUF, a community build of OpenMOSS-Team/MOSS-TTSD-v1.0
  f=moss_ttsd_q4_k_codec_f16.gguf
  curl -fL -C - --retry 5 -o $f "https://huggingface.co/christopherthompson81/MOSS-TTSD-GGUF/resolve/84c3a5cbbf5fbd395bb311de9e4a73738adebf92/$f"
  echo "68e3ba9b612f726de4af1896002e66ca4382e6ecb5c517e02e21a27a8a6e68a3  $f" | sha256sum -c
fi
du -sh "$D/audiocpp" "$D/models"
echo "Next: put your two voice clips in $D/refs/ (see the README), then  bash run.sh 8d-drama3-small-one-piece-emphasis"
