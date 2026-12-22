# Weights & Watts

Code, prompts and measured numbers from [Weights & Watts](https://www.youtube.com/@WeightsWatts), the YouTube channel that runs new open-weight models on hardware you might own, then on rented cards, and measures everything. Each episode has a folder here, so you can rerun its tests on your own card and hold your numbers up against ours.

| Episode | Folder | Models |
|---|---|---|
| 22 Dec 2026 | [`2026-12-22-claude-5-6-first-tests/`](2026-12-22-claude-5-6-first-tests/) | Claude Opus 5.6 and Sonnet 5.6, the day after launch: six prompts, both models at once on the same machine, live. An open-world game in three.js, a VFX shot from a C++ renderer, an animated explainer, a CGI shot in Blender, a disaster sandbox and a vertical 3D short. What each took, what it cost at API list prices, every file each model wrote, and the finished videos |
| 12 | [`ep12-last-burn/`](ep12-last-burn/) | DeepSeek V4.1 Flash and Qwen4-35B-A3B on the same RTX 3060 12 GB, with the same prompt: a lunar landing game in one HTML file. What each took to write it, the bugs in the flight code, one repair try each, and 7,098 test flights for each repair. With every game, the prompts and the test programs |
| 11 | [`ep11-qwen4-makes-an-anime/`](ep11-qwen4-makes-an-anime/) | Qwen4-35B-A3B and HyperFlow H3 Flash on the same RTX 3060 12 GB: Strata lends card memory for each shot, and Qwen4 in OpenCode runs an anime shoot. What sharing the card costs each model, the run, and a script and skill for sharing a card |
| 10 | [`ep10-qwen4-watches-video/`](ep10-qwen4-watches-video/) | Qwen4-35B-A3B on the same RTX 3060 12 GB, now reading video: Qwen's update to the draft layer (90.9 to about 100 tokens a second), the video Strata drops without a word, the open pull request that adds video built with our three fixes (reading on the card, each video read once, uploaded once), what a second of video costs in tokens, and a skill that walks a coding agent through the video build |
| 7 | [`ep07-qwen4-95-and-pictures/`](ep07-qwen4-95-and-pictures/) | Qwen4-35B-A3B on the same RTX 3060 12 GB at 95.7 tokens a second with Strata's draft layer, then Ollama and llama.cpp on the same file and one calculator job on all three. Pictures switched on, the card shared with a picture model, Qwen4's own test of that model, and the 50-second film it made, beside Sonnet 5.5's from the same prompts. With a skill that walks a coding agent through the speed-up and the pictures |
| 6 | [`ep06-qwen4-three-times-faster/`](ep06-qwen4-three-times-faster/) | Qwen4-35B-A3B on the same RTX 3060 12 GB, three times faster: the card moved to a 16-lane slot, a bigger reading batch, every llama.cpp setting we tried, then Strata on the same 4-bit files. Episode 5's four jobs run again with every file the model wrote, and a skill that walks a coding agent through the speed-up |
| 5 | [`ep05-qwen4-35b-a3b/`](ep05-qwen4-35b-a3b/) | Qwen4-35B-A3B in Unsloth's 4-bit build on an RTX 3060 12 GB with llama.cpp: speed and power under four settings, five coding jobs in Qwen Code with every file it wrote, Qwen3.8-27B on the same calculator job, and a skill that walks a coding agent through it all |
| 4 | [`ep04-233gb-on-12gb/`](ep04-233gb-on-12gb/) | DeepSeek V4.1 Flash, 233 GB in huihui's abliterated 1-bit build, on an RTX 3060 12 GB with Colibri: the install, the speed and what sets it, the power, and four coding jobs with every answer the model gave |
| 3 | [`ep03-casting-maya/`](ep03-casting-maya/) | One made-up actor, two pictures and five lines on five video models: HyperFlow H3 Flash on an RTX 3060 12 GB, HyperFlow and MiniMax H3 on Colab's A100, Google Flow and HeyGen |
| 2 | [`ep02-two-host-podcast/`](ep02-two-host-podcast/) | One minute of NotebookLM's two hosts made again: Fish Audio's Drama 3 small on an RTX 3060 12 GB, the complete Drama 3 on Colab's L4, Phonon on the processor, and Gemini 3.8 Flash TTS through an API. The earlier trials with MOSS-TTSD, VibeVoice and SoulX-Podcast are in its `behind-the-scenes/` |
| 1 | [`ep01-h3-image/`](ep01-h3-image/) | MiniMax H3-Image and Pruna's P-H3-Image, on an RTX 3060 12 GB and on Colab's L4 and A100 |

Each folder has its own README, which covers everything from installing to reading the results.

From 22 December 2026 a folder is named by the date its work was made, then a short name. That name never changes, and a video's finished files are attached to a release with the same name.

This repository holds code, prompts, settings and numbers. It holds no model weights and no generated pictures or audio: the scripts fetch the weights from the makers' own pages, and those come under the makers' own licences. Episodes 4, 5, 6 and 12 also hold the text, the web pages and the code the language models wrote, since those are their results.

By Kushal Sharma. The code is under the [MIT License](LICENSE).
