"""MOSS-TTSD v1.0, full bf16 weights, through the maker's own app code (MOSS-TTS clis/moss_ttsd_app.py,
run_inference with the app's defaults). Only change: reference wavs are read with soundfile instead of
torchaudio.load (torchaudio 2.9 needs torchcodec for loading).
  python run_moss.py <name> <dialogue.txt> [max_new_tokens]
"""
import json, sys, time
sys.path.insert(0, "/content/MOSS-TTS/clis"); sys.path.insert(0, "/content/run")
import numpy as np, soundfile as sf, torch
import moss_ttsd_app as app
from gpu_sampler import Sampler

def _load_audio(path):
    wav, sr = sf.read(path, dtype="float32", always_2d=True)
    return torch.from_numpy(wav.T.copy()).mean(dim=0, keepdim=True), int(sr)
import os
app._load_audio = _load_audio

# The only memory change: the maker's loader puts the audio tokenizer (MOSS-Audio-Tokenizer, fp32, 7.1 GB)
# on the card beside the bf16 model (15.6 GiB), which is more than an L4's 22 GiB. With CODEC_ON_CPU=1 the
# tokenizer stays on the processor in fp32 (the processor finds its device itself); the model is unchanged.
if os.environ.get("CODEC_ON_CPU") == "1":
    from transformers import AutoModel, AutoProcessor
    def _load_backend(model_path, codec_path, device_str, attn_implementation):
        device = torch.device(device_str); dtype = torch.bfloat16
        attn = app.resolve_attn_implementation(requested=attn_implementation, device=device, dtype=dtype)
        processor = AutoProcessor.from_pretrained(model_path, trust_remote_code=True, codec_path=codec_path)
        processor.audio_tokenizer = processor.audio_tokenizer.to("cpu"); processor.audio_tokenizer.eval()
        kw = {"trust_remote_code": True, "dtype": dtype}  # the README example passes dtype=; the app's torch_dtype loaded fp32 weights here
        if attn: kw["attn_implementation"] = attn
        model = AutoModel.from_pretrained(model_path, **kw).to(device); model.eval()
        return model, processor, device, int(getattr(processor.model_config, "sampling_rate", 24000))
    _cache = {}
    def _once(*a, **k):  # one load per process, however run_inference passes the arguments
        if 'b' not in _cache: _cache['b'] = _load_backend(*a, **k)
        return _cache['b']
    app.load_backend = _once
    torch.set_num_threads(os.cpu_count())

name, text_path = sys.argv[1], sys.argv[2]
max_new = int(sys.argv[3]) if len(sys.argv) > 3 else app.DEFAULT_MAX_NEW_TOKENS
refs = json.load(open("/content/refs/refs.json"))
clips = {c["name"]: c for c in refs["clips"]}
import os
A, B = clips[os.environ.get("MOSS_A", refs["default"]["moss_A"])], clips[os.environ.get("MOSS_B", refs["default"]["moss_B"])]
dialogue = open(text_path).read()
torch.manual_seed(7); torch.cuda.manual_seed_all(7); np.random.seed(7)
smp = Sampler(f"/content/out/{name}.trace.csv").start()
t0 = time.time()
model, processor, dev, sr = app.load_backend(app.MODEL_PATH, app.CODEC_MODEL_PATH, "cuda:0", app.DEFAULT_ATTN_IMPLEMENTATION)
load_s = time.time() - t0
torch.cuda.reset_peak_memory_stats()
audio_paths = [f"/content/refs/{A['name']}.wav", f"/content/refs/{B['name']}.wav", None, None, None]
prompts = ["[S1] " + A["text"], "[S2] " + B["text"], "", "", ""]
t1 = time.time()
(out_sr, audio), status = app.run_inference(2, *audio_paths, *prompts, dialogue,
    True, False, 1.1, 0.9, 50, 1.1, max_new, app.MODEL_PATH, app.CODEC_MODEL_PATH, "cuda:0", app.DEFAULT_ATTN_IMPLEMENTATION)
gen_s = time.time() - t1
card = smp.stop()
sf.write(f"/content/out/{name}.wav", audio, out_sr)
stats = {"name": name, "load_seconds": round(load_s, 1), "generate_seconds": round(gen_s, 1),
         "audio_seconds": round(len(audio) / out_sr, 2), "sample_rate": out_sr, "status": status,
         "max_new_tokens": max_new, "torch_max_allocated_mib": round(torch.cuda.max_memory_allocated() / 2**20),
         "torch_max_reserved_mib": round(torch.cuda.max_memory_reserved() / 2**20),
         "attn": app.resolve_attn_implementation(app.DEFAULT_ATTN_IMPLEMENTATION, torch.device("cuda:0"), torch.bfloat16),
         "param_dtypes": sorted({str(p.dtype) for p in model.parameters()}), "torch": torch.__version__, "codec_on_cpu": os.environ.get("CODEC_ON_CPU") == "1", "gpu": torch.cuda.get_device_name(0), "seed": 7, **card}
json.dump(stats, open(f"/content/out/{name}.json", "w"), indent=1)
print(json.dumps(stats, indent=1))
