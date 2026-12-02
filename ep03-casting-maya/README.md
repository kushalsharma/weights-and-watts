# Episode 3: Casting Maya with motion, five video models and one made-up actor

Watch the episode: https://youtu.be/D1OKPE3zDLA

Maya is a made-up character. The episode gives five ways of making video the same two pictures of her and the same five lines (a slate, then joy, grief, anger and fear) and plays every take: Google Flow, HeyGen, HyperFlow H3 Flash on a 12 GB RTX 3060 at home, and HyperFlow and the original MiniMax H3 on a rented A100.

Everything here is what you need to make the takes again on your own card or on a rented one, and to hold your numbers up against ours: every prompt as it was sent, the ComfyUI graph for the run at home, the code for the rented runs, and each take's measured facts.

There are no pictures, no video, no sound and no model weights in this folder. You bring your own two pictures, and the model files come from their makers' pages.

## The routes

| | Route | What ran | Card |
|---|---|---|---|
| A | Google Flow | Omni 1.2 Flash, "Ingredients" with the two pictures, 720p, 8 s | none of ours |
| B | HeyGen | Avatar 6 Turbo through Mume: the headshot and the sound of Flow's take of the same line | none of ours |
| C1 | At home | HyperFlow H3 Flash, the 3-bit reference build, in ComfyUI, 6 steps | RTX 3060, 12 GB |
| D1 | Rented | HyperFlow H3 Flash through its Python package, 8 steps | Colab A100, 80 GB |
| D2 | Rented | MiniMax H3 as released, through diffusers, 50 steps | Colab A100, 80 GB |

The three open routes (C1, D1, D2) made 1344 x 768, 124 frames (5.17 s at 24 frames a second) with seed 301, from the same prompt.

## The models

| Model | Made by | Model page | The files the episode ran |
|---|---|---|---|
| MiniMax H3 | MiniMax | [huggingface.co/MiniMaxAI/MiniMax-H3](https://huggingface.co/MiniMaxAI/MiniMax-H3) | the repository at revision `12253298`, read by diffusers (D2) |
| HyperFlow H3 Flash | Video Rebirth | [huggingface.co/VideoRebirthAI/hyperflow-h3-flash](https://huggingface.co/VideoRebirthAI/hyperflow-h3-flash) | at home: `ref2va_gguf/minimax_h3_ref2va_hyperflow_flash_14b-Q3_K_M.gguf`, 7.35 GB. Rented: what its Python package fetches for `ref2va` |
| The text encoder and the two VAEs, for ComfyUI | Comfy-Org's repackaging | [huggingface.co/Comfy-Org/MiniMax-H3](https://huggingface.co/Comfy-Org/MiniMax-H3) | `text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors` (15.69 GB), `vae/minimax_h3_video_vae_fp16.safetensors` (5.21 GB), `vae/minimax_h3_audio_vae_fp32.safetensors` (0.61 GB) |
| Omni 1.2 Flash | Google | [flow.google.com](https://flow.google.com) | hosted |
| Avatar 6 Turbo | HeyGen | [heygen.com](https://www.heygen.com) | hosted, called as `heygen/heygen-avatar-6-turbo` through [Mume](https://mume.ai) |

Sizes are as Hugging Face lists them, in decimal GB.

MiniMax H3 and HyperFlow H3 Flash come under the MiniMax H3 Community License. HyperFlow's model page says the licence restricts territory: it is not licensed in the EU, the UK, South Korea or the US without prior authorization from MiniMax. Read the licence on the model pages before you download.

## The prompts

Each file is a prompt exactly as it was sent.

- [`prompts/open-models/`](prompts/open-models/): the five prompts all three open routes read, written to the makers' full-reference guide. The pictures are named in the prompt in a set order: picture 1 is the headshot, picture 2 the body shot.
- [`prompts/flow/`](prompts/flow/): Flow's five prompts, in plain language.
- [`prompts/heygen.txt`](prompts/heygen.txt): the one prompt all five HeyGen takes were sent. The performance comes from the sound.

## At home, on a 12 GB card

[`home-3060/workflow-slate.json`](home-3060/workflow-slate.json) is the ComfyUI graph for the slate, in ComfyUI's API format: 6 steps, seed 301, 1344 x 768, 124 frames. For the other four lines, put that line's prompt from `prompts/open-models/` into node 5.

What our box had:

- ComfyUI at commit `995456d` (19 November 2026). `MiniMaxH3ReferenceToVideo` is ComfyUI's own node.
- [Video-Rebirth/ComfyUI-HyperFlow-Flash](https://github.com/Video-Rebirth/ComfyUI-HyperFlow-Flash) at `356649c`, for the `HyperFlowLoader` and `HyperFlowSigmas` nodes, and [city96/ComfyUI-GGUF](https://github.com/city96/ComfyUI-GGUF) at `6ea2651`.
- The four model files from the table above, the GGUF in `models/diffusion_models`, the text encoder in `models/text_encoders`, the two VAEs in `models/vae`.
- Your two pictures in ComfyUI's `input` folder as `headshot.png` and `body-shot.png`.

To run it, send the graph to ComfyUI's `/prompt` endpoint as `{"prompt": <the file's contents>}`.

How this file was made: our takes were sent by our own tool from a template with places for more pictures, a video and a sound. This file is that template with the slate's prompt and settings filled in, the empty places taken out, and our tool's own node for keeping a clip's last frames removed. The graph our tool sent was not kept, so this is rebuilt by the same rules, and it has not been run on its own in this form.

What a take took on the RTX 3060 (i9-9900X, 56 GB of memory): 1,018 to 1,021 s, 11.4 GB of card memory at peak, about 160 W on the card on average, about 45 Wh.

## Rented, on a Colab A100

[`colab-a100/`](colab-a100/) holds the code that made the rented takes:

- [`run_hyperflow.py`](colab-a100/run_hyperflow.py): HyperFlow H3 Flash through its own package. On an 80 GB card it keeps one part of the model on the card at a time.
- [`run_minimax_h3.py`](colab-a100/run_minimax_h3.py): MiniMax H3 as released, through diffusers. The transformer and the text encoder stay in the machine's memory and are lent to the card as they are used, so it needs a machine with 150 GB of memory or more.
- [`common.py`](colab-a100/common.py): what both share, including how the reference pictures are read.

Packages: `hyperflow-h3-flash @ git+https://github.com/Video-Rebirth/hyperflow-h3-flash` for the first; `diffusers>=0.40`, `transformers>=4.57`, `accelerate` and `av` for the second.

Each runner loads its model, then waits for jobs: JSON files dropped in `$RUNNER_DIR/in/`. It writes the video to `$OUT_DIR/<id>.mp4` and the take's seconds and card peak to `$OUT_DIR/<id>.json`. `$RUNNER_DIR/model.json` has to exist before it starts.

```bash
mkdir -p /content/run/in /content/out /content/refs   # put headshot.png and body-shot.png in /content/refs
cp model-hyperflow.json /content/run/model.json
RUNNER_DIR=/content/run OUT_DIR=/content/out PB_WORKFLOW=ref2va python run_hyperflow.py &
cp job-hyperflow-slate.json /content/run/in/
```

For MiniMax H3, use `model-minimax-h3.json`, `run_minimax_h3.py` and `job-minimax-h3-slate.json` the same way.

The two job files are the slate with the settings our takes had (8 steps for HyperFlow, 50 for MiniMax H3, seed 301). Our takes were started by our own tool, which installs the packages and writes these files on the machine. The job files it wrote were not kept, so the two here are written from the runners' code and the takes' settings, and the commands above have not been run by hand in this form.

What a take took on the A100 (80 GB, Colab's high-memory machine):

| | Seconds a take | Card memory at peak |
|---|---|---|
| HyperFlow H3 Flash, 8 steps | 350 to 388 | 61.5 GB |
| MiniMax H3, 50 steps | 2,267 to 2,601 | 20.6 GB |

Both ran back to back on one machine. With the downloads and the loading, that came to 44.26 Colab compute units, about $5.22.

## The hosted routes

- **Flow:** Video, Ingredients (the headshot, then the body shot), 16:9, 720p, 8 s, 24 credits a take, downloaded with Flow's free 1080p upscale.
- **HeyGen:** one photo (the headshot) and a finished sound track (the sound of Flow's take of the same line), 1080p. Each take came back in 43 to 60 s and cost $0.39. So the voice on this route is Flow's.

## The results

[`results/takes.csv`](results/takes.csv) has one row for each of the 25 takes: the route, the line, steps and seed, seconds to make, card memory at peak, the machine's memory, the card's average power and the watt-hours, Colab units, the video's size and length, its loudness, and whether speech recognition heard the line word for word. It heard every line in all 25.

- Every take, playable, with its settings and the prompts: https://testedlocally.com/projects/casting-maya
- Every take, with the full write-up: https://claude.ai/artifact/Gt4JuMLp9CedTqoVxm75Gb
