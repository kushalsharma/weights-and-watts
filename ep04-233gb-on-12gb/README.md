# Episode 4: a 233 GB model on a 12 GB card

Watch the episode: https://youtu.be/j1CqjfFWz4o

The model is DeepSeek V4.1 Flash in huihui's abliterated 1-bit build: five files, 233 GB. The card is an RTX 3060 with 12 GB. The episode runs the one on the other with [Colibri](https://github.com/JustVugg/colibri), measures how fast it writes and what sets that speed, and gives it four jobs to finish.

This folder holds what was run and what came back: the commands, the two benchmark scripts, every figure they recorded, the engine's own logs, every prompt, and every answer the model gave, including the four pages it wrote.

There are no model weights here and no pictures or recordings. The weights come from huihui's page and the engine from Colibri's.

## What it ran on

| | |
|---|---|
| Card | RTX 3060, 12 GB |
| Processor | Intel i9-9900X, 10 cores |
| Memory | 57 GB |
| Disk | NVMe, with the model's files on it |
| System | Ubuntu 26.04.1, NVIDIA driver 595.99.02 |
| Engine | Colibri v2.2.0, the prebuilt release, reaching the card through Vulkan |

## The model, and which upload

| | |
|---|---|
| Model | DeepSeek V4.1 Flash, by DeepSeek: [huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1017](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1017) |
| The build we ran | huihui's abliterated one: [huggingface.co/huihui-ai/Huihui-DeepSeek-V4.1-Flash-1017-abliterated-GGUF](https://huggingface.co/huihui-ai/Huihui-DeepSeek-V4.1-Flash-1017-abliterated-GGUF) |
| The files | `DeepSeek-V4.1-Flash-1017-UD-IQ1_S-00001-of-00005.gguf` to `-00005-of-00005.gguf`, 233 GB together |
| Size, by the file's own data | 748 billion parameters; 40 layers of 384 experts, 6 picked per layer for each token |

Abliterated means the model has been edited to refuse less. We did not test that side of it, only whether it runs and how fast. Read the licences on both model pages before you download.

**We measured huihui's first upload, downloaded on 4 and 5 November 2026.** huihui replaced four of the five files later in November, so a download today may not be the files we ran. [`run-1-install/model-files.sha256`](run-1-install/model-files.sha256) has the SHA-256 and the size in bytes of each of our five. If yours differ, you have the later upload, and your numbers may differ from ours for that reason alone.

## What is in each folder

The folder names carry our own run numbers. They go from 4 to 7; there is no folder for 5 or 6.

| Folder | What it is |
|---|---|
| [`run-1-install/`](run-1-install/) | [`commands.md`](run-1-install/commands.md): every command from an empty folder to the first answer, in order, with what each one printed. `serve.log`: the engine's log from that first check |
| [`run-2-4-speed-and-power/`](run-2-4-speed-and-power/) | Loading, speed and the card's power: one start with no expert history, then nine answers. [`bench.py`](run-2-4-speed-and-power/bench.py) is the script as run |
| [`run-7-what-sets-the-speed/`](run-7-what-sets-the-speed/) | One setting changed at a time: the card off, the disk read a slower way, an expert history, and an engine built from source. Its own [README](run-7-what-sets-the-speed/README.md) has the tables. [`bench7.py`](run-7-what-sets-the-speed/bench7.py) is the script as run |
| [`run-8-real-tasks/`](run-8-real-tasks/) | The four jobs: a calculator, a three.js solar system, a product page and a website for a story character, with thinking off and on. Its own [README](run-8-real-tasks/README.md) has each prompt, the settings, the timings and what we checked on each page |

In the two benchmark folders, `results.json` has every figure for every answer, `samples.csv` has one row a second for the whole run (the card's watts, memory and load, the machine's memory, the disk's bytes read, the processor's busy time), `serve*.log` is the engine's own log, and `answers/` has the text of each answer.

In the logs and records the box's home folder is written as `~`. Nothing else in them was changed.

## Loading

From [`run-2-4-speed-and-power/results.json`](run-2-4-speed-and-power/results.json):

| | |
|---|---|
| Ready for a question | 43.1 s after the start |
| Read from the disk while loading | 44.6 GB, at about 1.1 GB a second |
| Card memory in use | 10,569 MiB of 12,288 after loading; 11,360 MiB once it had answered |
| Machine memory in use | 43.6 GiB after loading, up to 50.7 GiB while answering |

Where the model sat, from the engine's log in run 1: the part every token needs for all 40 layers (5.42 GiB) and 622 experts (4.90 GiB) on the card; 4,637 experts (33.25 GiB) in memory; the rest on the disk until a token asks for it.

## Speed

Three passes of three prompts, streamed, at temperature 0. Pass 1 is right after the start. Pass 2 is the same prompts again. Pass 3 is three new prompts of the same kinds. Tokens a second are counted while the answer is being written, from the first piece of text to the last.

| Pass | Prompt | Tokens written | Seconds to first text | Tokens a second | Read from disk |
|---|---|---|---|---|---|
| 1, cold | Short answer | 40 | 10.1 | 1.92 | 25 GB |
| 1, cold | Story, about 400 words | 434 | 7.7 | 3.00 | 63 GB |
| 1, cold | Code | 643 | 9.3 | 1.77 | 300 GB |
| 2, same again | Short answer | 55 | 3.9 | 3.08 | 11 GB |
| 2, same again | Story | 507 | 4.1 | 3.47 | 44 GB |
| 2, same again | Code | 591 | 8.1 | 2.02 | 224 GB |
| 3, new prompts | Short answer | 56 | 6.1 | 2.76 | 17 GB |
| 3, new prompts | Story | 499 | 4.9 | 3.31 | 52 GB |
| 3, new prompts | Code | 334 | 9.4 | 2.06 | 126 GB |

The 300 GB for one answer is more than the whole model: it read some experts more than once.

One run of each. The prompts are at the top of `bench.py`.

## What sets the speed

The full tables are in [`run-7-what-sets-the-speed/README.md`](run-7-what-sets-the-speed/README.md). Two prompts, a 200 word story and a code task cut at 320 tokens, after a fresh start for each setting:

| Setting | Story, tokens a second | Code, tokens a second |
|---|---|---|
| Base, run first | 2.59 | 2.15 |
| Base again, run last | 2.61 | 2.39 |
| The card not used | 2.17 | 2.10 |
| The disk read through the system's file cache (`V41_DIRECT=0`) | 2.15 | 1.95 |
| Started from an expert history | 4.06 | 2.78 |

- The two base runs are the same setting. The gap between them on the code prompt (2.15 and 2.39) is how much two identical runs differed, so read the other rows with that in mind.
- The engine's log gives the disk's read rate as about 2.0 GB a second in the base runs and about 1.2 with `V41_DIRECT=0`. That is the episode's "disk slowed to about 60% of its speed".
- While it answered, the processor drew about 87 W and the card's compute sat at about 30%.
- The expert history is a file Colibri writes of which experts earlier answers used. Started with it, Colibri loads those onto the card first. The history here came from the prompts of runs 2 to 4, not from the two prompts it was then asked.

One run of each.

## Power

Read from the parts themselves, not at the wall: the card's own reading, and the kernel's energy counters for the processor and the memory. The real draw is higher.

| | Card | Processor | Memory | Together |
|---|---|---|---|---|
| At rest, nothing loaded | 12.4 W | 19.8 W | 1.0 W | about 33 W |
| Answering (base, story) | 24.0 W | 87.1 W | 2.5 W | about 114 W |

That came to 13.8 to 15.3 Wh for every 1,000 tokens in the base runs and 10.1 to 12.6 started from the expert history. The slower settings came to as much as 17.2. Runs 2 to 4 recorded the card's power only.

## The four jobs

One prompt each, in a new chat, with the model's thinking off. Context was 32,768 tokens. The details, and what was checked on each page, are in [`run-8-real-tasks/README.md`](run-8-real-tasks/README.md).

| Job | The page it wrote | Tokens written | Time | Tokens a second |
|---|---|---|---|---|
| Calculator | [`calculator.html`](run-8-real-tasks/calculator-take-2-thinking-off/calculator.html) | 2,077 | 11 min 2 s | 3.2 |
| Three.js solar system | [`solar-system.html`](run-8-real-tasks/threejs-take-1-thinking-off/solar-system.html) | 1,595 | 9 min 34 s | 2.9 |
| Product page | [`product-page.html`](run-8-real-tasks/product-page-thinking-off/product-page.html) | 5,847 | 34 min 25 s | 2.9 |
| Maya's site, a 685 token prompt | [`index.html`](run-8-real-tasks/maya-site/index.html) | 5,726 | 32 min 3 s | 3.1 |

Each page is the reply as the model wrote it, saved to a file. Download one and open it in a browser. The solar system loads three.js from a CDN, so it needs the internet. Maya's site asks for two pictures by file name; they are not in this repository, so their places show the descriptions.

With thinking on:

| Job | What happened |
|---|---|
| Calculator, thinking on | Stopped by hand after 47 minutes and 8,991 thinking tokens. It never started its answer. [`thinking.md`](run-8-real-tasks/calculator-take-1-thinking-on/thinking.md) is what it thought |
| Three.js solar system, thinking on, effort low | Finished in 48 min 12 s, about 37 minutes of that thinking. [The page](run-8-real-tasks/threejs-take-2-thinking-on/solar-system.html) passed the same checks as the one written in 9 min 34 s with thinking off |

The first try at Maya's site stopped the engine after seven seconds: the card ran out of memory reading a prompt longer than 512 tokens. Starting Colibri with `COLI_VK_V41_LAYERWISE=0`, the setting its log names, fixed it. The log lines are in the tasks README.

One finished run of each job. These jobs are the only test of answer quality we did on this build.

The jobs were sent through the local build of [Mume](https://mume.ai), our own app, which is not released. It sends Colibri an ordinary chat request with two more fields. To send a job yourself with thinking off:

```bash
curl -N http://127.0.0.1:8000/v1/chat/completions -H 'Content-Type: application/json' -d '{
  "model": "deepseek-v4.1-flash-colibri",
  "stream": true,
  "enable_thinking": false,
  "messages": [{"role": "user", "content": "Build a calculator as one HTML file, with the CSS and JavaScript inside it and no libraries. It needs the digits, a decimal point, add, subtract, multiply, divide, percent, clear and backspace. It should work with the mouse and the keyboard, and show \"Error\" when dividing by zero. Reply with only the code."}]
}'
```

For thinking on at low effort, send `"enable_thinking": true, "reasoning_effort": "low"`. We sent these through Mume, not by `curl`, so this command has not been run by hand in this form.

## Run it again

You need about 240 GB free on a fast disk, and a Linux box with an NVIDIA card and its driver. Ours had 57 GB of memory and a 12 GB card. We measured only this one box, so we cannot say what happens with less.

1. Download the five model files from huihui's page into one folder, and compare them with [`model-files.sha256`](run-1-install/model-files.sha256).
2. Follow [`run-1-install/commands.md`](run-1-install/commands.md): download Colibri's release, check it, unpack it, point it at the first of the five files, start it and ask one question. Change `M=` to your folder. Leave out `flock ~/gpu.lock`: that is our box's own rule for sharing the card.
3. For the speed table, run [`bench.py`](run-2-4-speed-and-power/bench.py). Before you do, change three lines at its top: `COLI` (where you unpacked Colibri), `MODEL` (your `.colibri` folder) and `DISK` (your disk's name in `/proc/diskstats`, such as `nvme0n1`). It also starts the server through `flock`; either leave that, since `flock` makes the lock file itself, or take it out of the `cmd` line. It needs Python 3 and the `tokenizers` package.

   ```bash
   python3 bench.py ./my-run
   ```

4. For the settings table, run [`bench7.py`](run-7-what-sets-the-speed/bench7.py) with `MODEL` and `DISK` changed the same way, and `COLI` changed or given as `BENCH_COLI`. It also reads the processor's and the memory's energy counters under `/sys/class/powercap/`, which on most systems only root can read until you allow it. Its second argument is an expert history file from an earlier run, for the "history" setting.

   ```bash
   python3 bench7.py ./my-run-7 ./my-run/expert-history
   ```

   `expert-history` is the file `bench.py` leaves in its folder of records.

5. Hold your `results.json` up against ours.

## Hand it to your coding agent

The files here are plain text, and each README says what was run, in order, and what it printed. If you use a coding agent, give it this folder and a goal, for example:

> Read `ep04-233gb-on-12gb/README.md` in github.com/kushalsharma/weights-and-watts and the files it links. Check that this machine has the disk space, the memory and an NVIDIA driver. Then follow `run-1-install/commands.md` to install Colibri and start the model, using the model files in `<my folder>`. Stop and tell me before anything that needs the admin password or downloads more than 1 GB. When the first answer comes back, run `bench.py` with its three paths set for this machine and show me my numbers beside the ones in the README.

## More

- The results page, where the four pages the model wrote run in your browser: https://claude.ai/artifact/GXBKYknUgvsuZ8wwAmK71Z
