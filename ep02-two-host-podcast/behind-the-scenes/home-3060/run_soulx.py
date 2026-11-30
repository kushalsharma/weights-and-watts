#!/usr/bin/env python3
"""Generate one SoulX-Podcast clip from its script JSON, in one long-form pass.

The same calls as the repo's cli/podcast.py (hf engine, seed, forward_longform,
turns joined end to end at 24 kHz), with timing and card memory written out.
Run from the SoulX-Podcast repo folder with PYTHONPATH set to it.

  python run_soulx.py --json s.json --model <dir> --out clip.wav --stats clip.json
"""
import argparse
import json
import time

import soundfile as sf
import torch

from soulxpodcast.utils.infer_utils import initiate_model, process_single_input
from soulxpodcast.utils.parser import podcast_format_parser


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", required=True)
    ap.add_argument("--model", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--stats", required=True)
    ap.add_argument("--seed", type=int, default=1988)
    a = ap.parse_args()

    inputs = podcast_format_parser(json.load(open(a.json, encoding="utf-8")))
    t0 = time.time()
    model, dataset = initiate_model(a.seed, a.model, "hf", False)
    data = process_single_input(dataset, inputs["text"], inputs["prompt_wav"], inputs["prompt_text"],
                                inputs["use_dialect_prompt"], inputs["dialect_prompt_text"])
    load_s = time.time() - t0
    loaded_mb = torch.cuda.memory_allocated() / 2**20

    torch.cuda.reset_peak_memory_stats()
    t1 = time.time()
    result = model.forward_longform(**data)
    gen_s = time.time() - t1

    wavs = result["generated_wavs"]
    turn_seconds = [round(w.shape[-1] / 24000, 2) for w in wavs]
    audio = torch.cat(wavs, dim=1).cpu().squeeze(0).numpy()
    sf.write(a.out, audio, 24000)
    seconds = len(audio) / 24000

    stats = {
        "model": a.model, "seed": a.seed, "turns": len(wavs), "turn_seconds": turn_seconds,
        "load_seconds": round(load_s, 1), "generate_seconds": round(gen_s, 1),
        "audio_seconds": round(seconds, 1), "realtime_factor": round(gen_s / seconds, 2),
        "torch_loaded_mb": round(loaded_mb),
        "torch_peak_allocated_mb": round(torch.cuda.max_memory_allocated() / 2**20),
        "torch_peak_reserved_mb": round(torch.cuda.max_memory_reserved() / 2**20),
        "torch": torch.__version__,
    }
    json.dump(stats, open(a.stats, "w"), indent=1)
    print(json.dumps(stats, indent=1))


if __name__ == "__main__":
    main()
