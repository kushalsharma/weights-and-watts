"""Makes video takes with MiniMax H3's own model (MiniMaxAI/MiniMax-H3, bfloat16, as released) from reference pictures
and a reference sound (ref2va), through diffusers, on one card.

Its 61.7 GB transformer and 62.1 GB text encoder do not fit on an 80 GB card together, and the transformer alone would
leave about 20 GB for a take that at 15 seconds with four pictures needs more. So both live in the machine's memory and
are lent to the card as they are used, by diffusers' own group offloading: the transformer one block at a time, the next
fetched on a stream of its own while one runs, and the text encoder layer by layer. The two VAEs stay on the card."""

import os

import torch
from common import MODEL, loaded, out_path, references, serve

REPO = "MiniMaxAI/MiniMax-H3"
# Both large parts are held in the machine's memory (about 124 GB, the transformer's part pinned), with room besides.
LEAST_MEMORY_GB = 150

pipe = None


def revision():
    """The commit of the repository the worker downloaded, so the files read are the ones fetched."""
    return next((d.get("revision") for d in MODEL.get("download", []) if d.get("repo") == REPO), None)


def memory_gb():
    try:
        with open("/proc/meminfo") as f:
            return int(f.read().split("MemTotal:")[1].split()[0]) / 1e6
    except (OSError, IndexError, ValueError):
        return None


def load():
    from diffusers import ModularPipeline
    from diffusers.hooks import apply_group_offloading

    have = memory_gb()
    if have is not None and have < LEAST_MEMORY_GB:
        raise RuntimeError(f"MiniMax H3 needs a machine with {LEAST_MEMORY_GB} GB of memory or more; this one has {round(have)} GB")
    rev = revision()
    p = ModularPipeline.from_pretrained(REPO, workflow="ref2va", **({"revision": rev} if rev else {}))
    p.load_components(dtype=torch.bfloat16)
    transformer = getattr(p, "transformer_ref", None) or p.transformer
    transformer.requires_grad_(False)
    p.text_encoder.requires_grad_(False)
    cuda, cpu = torch.device("cuda"), torch.device("cpu")
    transformer.enable_group_offload(onload_device=cuda, offload_device=cpu, offload_type="block_level", num_blocks_per_group=1, use_stream=True)
    # Unpinned, so the two parts together don't lock 124 GB of the machine's memory: it is read once a take.
    apply_group_offloading(p.text_encoder.model, onload_device=cuda, offload_device=cpu, offload_type="leaf_level")
    p.vae.to(cuda)
    p.audio_vae.to(cuda)
    return p


def make(job):
    from diffusers.utils.export_utils import encode_video

    j = job["input"]
    if (j.get("workflow") or "ref2va") != "ref2va":
        raise ValueError(f"MiniMax H3 is run here from references only, not {j.get('workflow')}")
    if not j.get("references"):
        raise ValueError("a take from references came with none")
    kw = dict(
        prompt=j["prompt"],
        # Read before anything else, so a reference that can't be used costs nothing.
        references=references(j["references"]),
        num_frames=int(j.get("frames") or 124),
        num_inference_steps=int(j.get("steps") or 50),
        generator=torch.Generator().manual_seed(int(j.get("seed") or 42)),
        output=["videos", "audio", "sampling_rate"],
    )
    if j.get("height") and j.get("width"):
        kw.update(height=int(j["height"]), width=int(j["width"]))
    torch.cuda.reset_peak_memory_stats()
    r = pipe(**kw)
    tmp = out_path(job) + ".part.mp4"
    encode_video(r["videos"][0], fps=24, output_path=tmp, audio=r["audio"][0], audio_sample_rate=r["sampling_rate"])
    os.replace(tmp, out_path(job))
    return {"peakGb": round(torch.cuda.max_memory_allocated() / 2**30, 1)}


if __name__ == "__main__":
    pipe = load()
    loaded(workflow="ref2va", transformer="streamed a block at a time", textEncoder="lent layer by layer")
    serve(make)
