"""Makes video takes with HyperFlow H3 Flash: from words (t2va), from a first and last frame (fl2va), or from
reference pictures and a reference sound (ref2va)."""

import gc
import os

import torch
from common import loaded, out_path, references, serve

pipes = {}


def memory(card_gib):
    """Where the model is kept on a card of this many GiB, as the package's README sets it for one card: everything
    on the card from 90 GiB, one part at a time from 60 GiB (an A100 80 GB), else streamed a block at a time; and
    below 32 GiB every block's work is cut into slices, which the README needs for 15-second takes from references."""
    offload = "none" if card_gib >= 90 else "model" if card_gib >= 60 else "stream"
    return {"offload": offload, "block_chunk": 16384 if card_gib < 32 else 0}


def card_gib():
    return torch.cuda.get_device_properties(0).total_memory / 2**30


def pipe(workflow):
    if workflow not in pipes:
        from hyperflow_h3_flash import load_pipeline

        # One pipeline at a time: the old one's weights are let go of, on the card and in pinned memory, before the
        # next is read in. Two at once would not fit in the machine's memory.
        pipes.clear()
        gc.collect()
        torch.cuda.empty_cache()
        pipes[workflow] = load_pipeline(workflow, **memory(card_gib()))
    return pipes[workflow]


def make(job):
    from diffusers.utils.export_utils import encode_video

    j = job["input"]
    workflow = j.get("workflow") or "t2va"
    kw = dict(
        prompt=j["prompt"],
        num_frames=int(j.get("frames") or 124),
        num_inference_steps=int(j.get("steps") or 6),
        generator=torch.Generator().manual_seed(int(j.get("seed") or 42)),
        output=["videos", "audio", "sampling_rate"],
    )
    if j.get("height") and j.get("width"):
        kw.update(height=int(j["height"]), width=int(j["width"]))
    if workflow == "ref2va":
        if not j.get("references"):
            raise ValueError("a take from references came with none")
        # Read before the pipeline is loaded, so a reference that can't be used costs no load.
        kw["references"] = references(j["references"])
    elif j.get("image"):
        from diffusers.utils import load_image

        kw["image"] = load_image(j["image"])
        if j.get("lastImage"):
            kw["last_image"] = load_image(j["lastImage"])
    p = pipe(workflow)
    torch.cuda.reset_peak_memory_stats()
    r = p(**kw)
    tmp = out_path(job) + ".part.mp4"
    encode_video(r["videos"][0], fps=24, output_path=tmp, audio=r["audio"][0], audio_sample_rate=r["sampling_rate"])
    os.replace(tmp, out_path(job))
    return {"peakGb": round(torch.cuda.max_memory_allocated() / 2**30, 1)}


if __name__ == "__main__":
    # The first take's pipeline, which the worker names; from words when it doesn't.
    first = os.environ.get("PB_WORKFLOW") or "t2va"
    if first not in ("t2va", "fl2va", "ref2va"):
        first = "t2va"
    pipe(first)
    loaded(workflow=first, **memory(card_gib()))
    serve(make)
