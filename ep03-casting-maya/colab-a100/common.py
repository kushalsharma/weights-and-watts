"""What every runner shares."""

import json
import os
import sys
import time
import traceback

RUN = os.environ.get("RUNNER_DIR", "/content/pb/run/test")
OUT = os.environ.get("OUT_DIR", "/content/pb/out")
ROOT = os.environ.get("PB_ROOT", "/content/pb")
MODEL = json.load(open(os.path.join(RUN, "model.json")))


def loaded(**facts):
    tmp = os.path.join(RUN, "state.json.tmp")
    json.dump({"loaded": True, **facts}, open(tmp, "w"))
    os.replace(tmp, os.path.join(RUN, "state.json"))
    print("loaded", facts, flush=True)


def out_path(job):
    return os.path.join(OUT, f"{job['id']}.{job['ext']}")


def serve(make):
    inbox = os.path.join(RUN, "in")
    os.makedirs(inbox, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    while True:
        names = sorted(n for n in os.listdir(inbox) if n.endswith(".json"))
        if not names:
            time.sleep(0.5)
            continue
        path = os.path.join(inbox, names[0])
        job = json.load(open(path))
        os.remove(path)
        print("making", job["id"], flush=True)
        t = time.time()
        try:
            result = make(job) or {}
            result["seconds"] = round(time.time() - t, 1)
            if not os.path.exists(out_path(job)):
                result = {"error": "The model finished without a file."}
        except Exception as e:
            traceback.print_exc()
            result = {"error": str(e)[:400]}
        tmp = os.path.join(OUT, f"{job['id']}.json.tmp")
        json.dump(result, open(tmp, "w"))
        os.replace(tmp, os.path.join(OUT, f"{job['id']}.json"))
        print("made", job["id"], result, flush=True)
        sys.stdout.flush()


# What MiniMax H3's references may be, by kind, and how many of each one take may have (diffusers' own limits, which
# HyperFlow H3 Flash's command line keeps too).
REFERENCE_KINDS = ("image", "video", "audio")
REFERENCE_LIMITS = {"image": 9, "video": 3, "audio": 3}
MOST_REFERENCES = 12


def references(refs):
    """A take's references, checked, then read in the order the prompt names them (<Picture 1>, ... <Audio 1>) by
    diffusers' own reference classes. Used by every MiniMax H3 runner, HyperFlow's and MiniMax's own."""
    counts = {k: 0 for k in REFERENCE_KINDS}
    for r in refs:
        if r.get("kind") not in REFERENCE_KINDS:
            raise ValueError(f"a reference of an unknown kind: {r.get('kind')}")
        if not os.path.exists(r["file"]):
            raise ValueError(f"a reference isn't on the machine: {os.path.basename(r['file'])}")
        counts[r["kind"]] += 1
    for kind, most in REFERENCE_LIMITS.items():
        if counts[kind] > most:
            raise ValueError(f"{counts[kind]} {kind} references; a take takes at most {most}")
    if len(refs) > MOST_REFERENCES:
        raise ValueError(f"{len(refs)} references; a take takes at most {MOST_REFERENCES}")
    if counts["audio"] and not (counts["image"] or counts["video"]):
        raise ValueError("a reference sound needs a picture or a video beside it")
    from diffusers.modular_pipelines.minimax_h3 import MiniMaxH3AudioReference, MiniMaxH3ImageReference, MiniMaxH3VideoReference

    load = {"image": MiniMaxH3ImageReference, "video": MiniMaxH3VideoReference, "audio": MiniMaxH3AudioReference}
    return [load[r["kind"]].from_file(r["file"]) for r in refs]
