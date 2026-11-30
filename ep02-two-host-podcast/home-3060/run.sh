#!/bin/bash
# One Drama 3 small take through the audio.cpp server, run the way episode 2's takes at home were run: the server is
# started for this one take with the take's config, sent the take's request, and stopped.
#   bash run.sh takes/one-line-a-piece-emphasis     # uses takes/<name>.server.json and takes/<name>.request.json
# Writes out/<name>.wav, out/<name>.json (load and generation seconds, the config and request), out/<name>.smi.json
# (the card's memory before and at its peak, read once a second) and out/<name>.log.
set -euo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
pair="${1:?usage: bash run.sh takes/<name>}"
pair="${pair%.server.json}"; pair="${pair%.request.json}"
[ -f "$pair.server.json" ] || pair="$D/$pair"
name="$(basename "$pair")"
server=$(find "$D/audiocpp/bin" -name audiocpp_server -type f 2>/dev/null | head -1)
[ -n "$server" ] || { echo "No audio.cpp server here yet: run  bash setup.sh  first."; exit 1; }
libs=$(find "$D/audiocpp/lib" -name '*.so*' -exec dirname {} \; | sort -u | paste -sd: -)
# The audio.cpp binary also links NCCL (libnccl.so.2), which its release doesn't ship. Ours came from an existing
# Python environment's nvidia/nccl/lib folder: point NCCL_LIB at a folder that has it.
export LD_LIBRARY_PATH="$libs${NCCL_LIB:+:$NCCL_LIB}${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
mkdir -p "$D/out/tmp"
# The settings name the model and the voice clips relative to this folder (ours were absolute paths on our machine);
# the server gets absolute ones. Nothing else in the config or the request changes.
python3 - "$D" "$pair" "$D/out/tmp/$name" <<'PY'
import json, os, sys
here, src, dst = sys.argv[1:]
fix = lambda p: p if os.path.isabs(p) else os.path.join(here, p)
cfg = json.load(open(src + ".server.json")); req = json.load(open(src + ".request.json"))
missing = []
for m in cfg.get("models", []):
    m["path"] = fix(m["path"]); os.path.exists(m["path"]) or missing.append(m["path"])
refs = json.loads(req["options"]["references"])
for r in refs:
    r["audio_path"] = fix(r["audio_path"]); os.path.exists(r["audio_path"]) or missing.append(r["audio_path"])
req["options"]["references"] = json.dumps(refs, ensure_ascii=False, separators=(",", ":"))
if missing:
    sys.exit("Not here yet: " + ", ".join(missing) + "\n(the model comes from setup.sh; the voice clips are yours, see GUIDE.md)")
json.dump(cfg, open(dst + ".server.json", "w"), ensure_ascii=False, indent=1)
json.dump(req, open(dst + ".request.json", "w"), ensure_ascii=False)
PY
cd "$D/out"
bash "$D/gpu_job.sh" "$name" python3 -I "$D/run_audiocpp.py" --server "$server" \
  --config "tmp/$name.server.json" --request "tmp/$name.request.json" --out "$name.wav" --stats "$name.json"
