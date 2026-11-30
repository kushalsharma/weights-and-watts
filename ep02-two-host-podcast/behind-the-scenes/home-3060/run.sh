#!/bin/bash
# One take through the audio.cpp server, measured: card memory, power and watt-hours from nvidia-smi every 0.5 s.
#   bash run.sh <take>          # a pair in requests/: <take>.server.json and <take>.request.json
# Writes out/<take>.wav, out/<take>.json (load and generation seconds), out/<take>.smi.json (card memory peak, power,
# watt-hours) and out/<take>.trace.csv. MOSS-TTSD takes need the spill setting below; Drama 3 small does not.
set -euo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
take="$1"
server=$(find "$D/audiocpp/bin" -name audiocpp_server -type f | head -1)
[ -n "$server" ] || { echo "No audio.cpp server here yet: run  bash setup.sh  first."; exit 1; }
libs=$(find "$D/audiocpp/lib" -name '*.so*' -exec dirname {} \; | sort -u | paste -sd: -)
# audio.cpp's binary also links NCCL (libnccl.so.2), which the release does not ship. On our machine it came from an
# existing Python environment's nvidia/nccl/lib; point NCCL_LIB at a folder that has it.
export LD_LIBRARY_PATH="$libs${NCCL_LIB:+:$NCCL_LIB}${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
case "$take" in *moss*) export GGML_CUDA_ENABLE_UNIFIED_MEMORY=1 ;; esac
mkdir -p "$D/out/tmp"
# The files in requests/ name the model and the voice clips relative to this folder; the server gets absolute paths.
for kind in server request; do
  python3 - "$D" "$D/requests/$take.$kind.json" "$D/out/tmp/$take.$kind.json" <<'PY'
import json, os, sys
here, src, dst = sys.argv[1:]
d = json.load(open(src))
def fix(p): return p if os.path.isabs(p) else os.path.join(here, p)
for m in d.get("models", []):
    m["path"] = fix(m["path"])
o = d.get("options", {})
if "references" in o:
    refs = json.loads(o["references"])
    for r in refs:
        r["audio_path"] = fix(r["audio_path"])
    o["references"] = json.dumps(refs, ensure_ascii=False)
if "voice_samples" in o:
    o["voice_samples"] = ",".join(fix(p) for p in o["voice_samples"].split(","))
json.dump(d, open(dst, "w"), ensure_ascii=False, indent=1)
PY
done
cd "$D/out"
bash "$D/gpu_trace.sh" "$take" python3 -I "$D/run_audiocpp.py" --server "$server" \
  --config "$D/out/tmp/$take.server.json" --request "$D/out/tmp/$take.request.json" --out "$D/out/$take.wav" --stats "$D/out/$take.json"
