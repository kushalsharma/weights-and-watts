#!/bin/bash
# audio.cpp v0.9.6 Colab CUDA binary + cudart, SHA-256 checked; Drama 3 complete model Q3_K_S GGUF (Jmica/Drama-3-GGUF V2).
# As it ran on the rented L4, with its folders (/content/...) made this folder's: acpp-dl/, acpp/, models/, out/.
#   bash setup_drama.sh
set -x
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$D"; mkdir -p acpp-dl acpp models out
R=https://github.com/0xShug0/audio.cpp/releases/download/v0.9.6
( cd acpp-dl
  curl -sSLO $R/audio-v0.9.6-bin-ubuntu-x64-cuda12.8-colab.tar.gz
  curl -sSLO $R/audio-v0.9.6-cudart-ubuntu-x64-cuda12.8.tar.gz
  cat > sums <<S
0cd6629b4e328a21bcf4a2359fe7ed615e1dc562073d01c8723c45cb7b724ffe  audio-v0.9.6-bin-ubuntu-x64-cuda12.8-colab.tar.gz
5a1ce16249114ef8d15ba3871fe5c7e1935354f21577e8a01de1a2286c026320  audio-v0.9.6-cudart-ubuntu-x64-cuda12.8.tar.gz
S
  sha256sum -c sums && for t in *.tar.gz; do tar -xzf $t -C "$D/acpp"; done )
echo "ACPP-READY $?"
find "$D/acpp" -name audiocpp_server -o -name '*.so*' | head -50
pip install -q -U "huggingface_hub[hf_xet]" >/dev/null 2>&1
export HF_HUB_DISABLE_TELEMETRY=1
F=drama-3-backbone-8bit-experts-Q3_K_S.gguf
hf download Jmica/Drama-3-GGUF $F README.md LICENSE NOTICE --revision 060acc8e5d9e5d16baf647c775dfe1a1438f5f35 --local-dir "$D/models"
echo "DRAMA-DL-DONE $?"
echo "c3f86b7e831e05769f21561950d6604d48edda684aa123b7ca763314fc5a6223  $D/models/$F" | sha256sum -c && echo DRAMA-SHA-OK
ls -l "$D/models"
