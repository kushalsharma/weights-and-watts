#!/usr/bin/env python3
"""Generate one VibeVoice clip from a "Speaker N: ..." script, in one pass.

Follows demo/inference_from_file.py of the community fork (same processor call,
10 diffusion steps, cfg 1.3, no sampling), with the voices given as paths and
the timing and card memory written to a JSON file.

  python run_vibevoice.py --model <dir or repo id> --script s.txt \
      --voices a.wav b.wav --out clip.wav --stats clip.json [--attn sdpa]

A model folder that was saved already quantised with bitsandbytes (it has a
quantization_config in config.json) loads as such without any extra flag.
"""
import argparse
import json
import re
import time

import torch

from vibevoice.modular.modeling_vibevoice_inference import VibeVoiceForConditionalGenerationInference
from vibevoice.processor.vibevoice_processor import VibeVoiceProcessor


def read_script(path):
    rows = []
    for line in open(path, encoding="utf-8"):
        line = line.strip()
        if not line:
            continue
        m = re.match(r"^Speaker\s+(\d+):\s*(.+)$", line)
        if not m:
            raise SystemExit(f"not a speaker line: {line!r}")
        rows.append(f"Speaker {m.group(1)}: {m.group(2)}")
    return "\n".join(rows).replace("’", "'"), len(rows)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--script", required=True)
    ap.add_argument("--voices", nargs="+", required=True, help="one wav per speaker, in speaker order")
    ap.add_argument("--out", required=True)
    ap.add_argument("--stats", required=True)
    ap.add_argument("--attn", default="flash_attention_2", choices=["flash_attention_2", "sdpa"])
    ap.add_argument("--cfg", type=float, default=1.3)
    ap.add_argument("--steps", type=int, default=10)
    ap.add_argument("--seed", type=int, default=None)
    a = ap.parse_args()

    if a.seed is not None:
        torch.manual_seed(a.seed)
        torch.cuda.manual_seed_all(a.seed)

    script, n_lines = read_script(a.script)
    t0 = time.time()
    processor = VibeVoiceProcessor.from_pretrained(a.model)
    attn = a.attn
    try:
        model = VibeVoiceForConditionalGenerationInference.from_pretrained(
            a.model, torch_dtype=torch.bfloat16, device_map="cuda", attn_implementation=attn)
    except Exception as e:  # flash-attn not installed: same fallback as the demo
        if attn != "flash_attention_2":
            raise
        print(f"flash_attention_2 unavailable ({type(e).__name__}: {e}); using sdpa")
        attn = "sdpa"
        model = VibeVoiceForConditionalGenerationInference.from_pretrained(
            a.model, torch_dtype=torch.bfloat16, device_map="cuda", attn_implementation=attn)
    model.eval()
    model.set_ddpm_inference_steps(num_steps=a.steps)
    load_s = time.time() - t0
    loaded_mb = torch.cuda.memory_allocated() / 2**20

    inputs = processor(text=[script], voice_samples=[a.voices], padding=True,
                       return_tensors="pt", return_attention_mask=True)
    for k, v in inputs.items():
        if torch.is_tensor(v):
            inputs[k] = v.to("cuda")

    torch.cuda.reset_peak_memory_stats()
    t1 = time.time()
    with torch.no_grad():
        out = model.generate(**inputs, max_new_tokens=None, cfg_scale=a.cfg,
                             tokenizer=processor.tokenizer,
                             generation_config={"do_sample": False},
                             verbose=True, is_prefill=True)
    gen_s = time.time() - t1

    audio = out.speech_outputs[0]
    seconds = audio.shape[-1] / 24000
    processor.save_audio(audio, output_path=a.out)

    stats = {
        "model": a.model, "attention": attn, "cfg": a.cfg, "steps": a.steps, "seed": a.seed,
        "lines": n_lines, "voices": a.voices,
        "load_seconds": round(load_s, 1), "generate_seconds": round(gen_s, 1),
        "audio_seconds": round(seconds, 1), "realtime_factor": round(gen_s / seconds, 2),
        "torch_loaded_mb": round(loaded_mb), "torch_peak_allocated_mb": round(torch.cuda.max_memory_allocated() / 2**20),
        "torch_peak_reserved_mb": round(torch.cuda.max_memory_reserved() / 2**20),
        "prompt_tokens": int(inputs["input_ids"].shape[1]),
        "total_tokens": int(out.sequences.shape[1]),
        "torch": torch.__version__,
    }
    json.dump(stats, open(a.stats, "w"), indent=1)
    print(json.dumps(stats, indent=1))


if __name__ == "__main__":
    main()
