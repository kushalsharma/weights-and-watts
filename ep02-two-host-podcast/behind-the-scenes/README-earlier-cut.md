# Episode 2: a two-host podcast like NotebookLM's, at home and through an API

Watch the episode: coming soon <!-- VIDEO LINK: replace "coming soon" with the episode's YouTube URL (https://www.youtube.com/watch?v=…) -->

Everything here is what you need to redo the episode's takes on your own card, on a rented one in Colab, or through an API, and to hold your numbers up against ours: the two-minute script every two-host model read, the exact settings each take was sent with, the commands, and the script writer that wrote the script in passes. The server configs and requests in this folder are the ones each take was sent with, copied from that take's own record, with two changes: our machine's folders are replaced by folders inside this one, and the words of the voice clips are left for you to fill in (see below). The shell scripts are the ones that ran, with their folders made relative the same way. These adapted copies have not been run again.

There is no audio and there are no model weights in this folder. The scripts fetch the weights from the makers' own pages, and the voices are the ones you bring.

## The routes

| | Route | What ran | Card |
|---|---|---|---|
| 1 | At home, on the processor | Phonon, one sentence at a time, two stock voices | none |
| 2 | At home, on the graphics card | Five open models that voice both hosts in one pass: VibeVoice 1.5B and 7B, SoulX-Podcast, MOSS-TTSD and Drama 3 | RTX 3060, 12 GB |
| 3 | Rented, on Colab | The complete Drama 3 and MOSS-TTSD at full precision | NVIDIA L4, 24 GB |
| 4 | Through an API | Gemini 3.8 Flash TTS, both hosts in one request | none of ours |

The script for every route came from the same place: a language model writing in passes, in `chain/`.

## The models

| Model | Made by | Model page | The files the episode ran |
|---|---|---|---|
| Phonon | Gradium | [github.com/gradium-ai/xn-ptts](https://github.com/gradium-ai/xn-ptts), voices at [huggingface.co/gradium/phonon-voices](https://huggingface.co/gradium/phonon-voices) | the `ptts` Python package, version 0.7.1, stock voices Harper and Miles |
| VibeVoice 1.5B | Microsoft | [huggingface.co/microsoft/VibeVoice-1.5B](https://huggingface.co/microsoft/VibeVoice-1.5B) | Microsoft's weights, run with the community code at [github.com/vibevoice-community/VibeVoice](https://github.com/vibevoice-community/VibeVoice), commit `952326d` |
| VibeVoice 7B | Microsoft | the 4-bit community build at [huggingface.co/DevParker/VibeVoice7b-low-vram](https://huggingface.co/DevParker/VibeVoice7b-low-vram) | folder `4bit/`, the same code |
| SoulX-Podcast 1.7B | Soul AI Lab | [huggingface.co/Soul-AILab/SoulX-Podcast-1.7B](https://huggingface.co/Soul-AILab/SoulX-Podcast-1.7B) | the official code at [github.com/Soul-AILab/SoulX-Podcast](https://github.com/Soul-AILab/SoulX-Podcast), commit `5ac9c0e` |
| MOSS-TTSD v1.0 | OpenMOSS | [huggingface.co/OpenMOSS-Team/MOSS-TTSD-v1.0](https://huggingface.co/OpenMOSS-Team/MOSS-TTSD-v1.0) | at home, the 4-bit community build at [huggingface.co/christopherthompson81/MOSS-TTSD-GGUF](https://huggingface.co/christopherthompson81/MOSS-TTSD-GGUF), `moss_ttsd_q4_k_codec_f16.gguf`; on Colab, the maker's own weights in bf16 with its code at [github.com/OpenMOSS/MOSS-TTS](https://github.com/OpenMOSS/MOSS-TTS) |
| Drama 3 | Fish Audio | [huggingface.co/fishaudio/drama-3](https://huggingface.co/fishaudio/drama-3): 41.5 GB at full size | at home, the small community build at [huggingface.co/pentacoxian-dev/drama3-small-GGUF](https://huggingface.co/pentacoxian-dev/drama3-small-GGUF), `drama3-small-IQ3_XXS.gguf`: 10.5 GB. On Colab, every expert kept, at [huggingface.co/Jmica/Drama-3-GGUF](https://huggingface.co/Jmica/Drama-3-GGUF), `drama-3-backbone-8bit-experts-Q3_K_S.gguf`: 20.3 GB |
| Gemini 3.8 Flash TTS | Google | Google's speech generation guide, [aistudio.google.com/docs/speech-generation](https://aistudio.google.com/docs/speech-generation) | hosted, voices Sulafat and Zubenelgenubi |

MOSS-TTSD and Drama 3 ran through audio.cpp v0.9.6, the official release at [github.com/0xShug0/audio.cpp](https://github.com/0xShug0/audio.cpp/releases/tag/v0.9.6), except MOSS-TTSD on Colab, which ran on the maker's own code. Sizes are as Hugging Face lists them, in decimal GB. The model files come under their makers' own licences, which are on each model page. The MIT licence in this repository covers our code only.

## The script the models read

Every two-host take at home and on Colab, and the first API take, read the same two minutes: the opening of a fifteen-minute script the chain in `chain/` wrote from the story bible of our science-fiction series, The Echo of Lazarus. The bible isn't shared, so neither is the full script, but the two minutes are, in `passage/`, written the way each model takes them:

| File | What it is | Read in |
|---|---|---|
| `vibevoice.txt` | `Speaker 1:` / `Speaker 2:` lines | trials 1 and 2 |
| `soulx.json` | the lines with SoulX's own two voice clips | trial 3 |
| `moss.txt`, `moss-cleaned.txt` | `[S1]` / `[S2]` lines | trials 4, 7 and 14 |
| `drama3.txt` | `<\|speaker:0\|>` / `<\|speaker:1\|>` lines | trials 5, 8, 13a |
| `drama3-tagged.txt` | the same with laughs, a sigh, pauses and a whisper written in | trials 6 and 6b |
| `drama3-cleaned.txt` | each one-word reaction joined onto the next line, the spelled-out hesitations taken out | 8b, 8c, the 8d clip takes, 13b to 13d; trial 9 through the API |
| `drama3-cleaned-emphasis.txt` | the cleaned lines with 28 places marked for stress | the 8d take we picked, 13e |
| `drama3-cleaned-emphasis-hooks.txt` | the same plus four stage directions | 8d with stage directions, 13f |

Later in the episode the original's own opening two minutes were read the same ways (trials 12b to 12d and 15), and so was the whole 59-minute original. Those words are the original's, not ours, so they aren't in this folder.

### Your voices

The models clone a voice by carrying on from it: you give each host a few seconds of someone talking and the exact words they said, and the model continues as if that person had kept going with your script. From trial 7 on, the takes at home and on Colab cloned NotebookLM's two hosts, from clips cut from NotebookLM episodes. Those clips aren't shared, since this repository carries no audio. Use clips of your own voice, of someone who has agreed to it, or a model's stock voices (trials 1 to 6 used VibeVoice's shipped clips), and put them in `home-3060/refs/` as `host-a.wav` and `host-b.wav` (on Colab, `/content/refs/`). Then write each clip's words into the request where it says `THE WORDS SPOKEN IN refs/host-a.wav`. Speaker 0, `[S1]` and host A are the same host throughout.

## The hardware

| | At home | Colab |
|---|---|---|
| Card | NVIDIA GeForce RTX 3060, 12 GB (11,911 MiB usable) | NVIDIA L4, 24 GB |
| Processor and memory | Intel Core i9-9900X, 53 GB | as Colab gave it |
| System | Linux, NVIDIA driver 595.99.02 | Colab's |
| Compute units an hour | | 2.33 |

## What you need

- An NVIDIA card and Linux for the card routes. The audio.cpp release used here is its Ubuntu CUDA 12.8 build.
- Card memory: at home the takes peaked at 11,839 MiB of the 3060's 12 GB. On the L4 the complete Drama 3 peaked at 20,324 MiB and MOSS-TTSD at 17,194 MiB.
- Disk: 10.5 GB for Drama 3 small and 9.5 GiB for MOSS-TTSD q4_k, plus 1.4 GB for audio.cpp. On Colab, 20.3 GB for the complete Drama 3 and the MOSS-TTSD weights and environment on top.
- Python 3 and `curl`. For the processor read, Python 3.9 or newer.

## Run it at home

```
# from a clone of this repository
cd ep02-two-host-podcast/behind-the-scenes/home-3060
bash setup.sh                                          # audio.cpp v0.9.6, Drama 3 small and MOSS-TTSD q4_k, hash-checked
# put host-a.wav and host-b.wav in refs/, and write their words into the request you want (see "Your voices")
bash run.sh 8d-drama3-small-one-piece-emphasis         # the take we picked at home
```

`run.sh <take>` starts the audio.cpp server with `requests/<take>.server.json`, sends `requests/<take>.request.json`, and stops it. It writes `out/<take>.wav`, the load and generation seconds in `out/<take>.json`, and the card's memory, power and watt-hours in `out/<take>.smi.json`, from `nvidia-smi` every half second (`gpu_trace.sh`). The audio.cpp binary also needs NCCL (`libnccl.so.2`), which its release doesn't ship; on our machine it came from an existing Python environment, so point `NCCL_LIB` at a folder that has it. MOSS-TTSD takes switch on `GGML_CUDA_ENABLE_UNIFIED_MEMORY=1`, which lets an allocation that doesn't fit the card spill into system memory: without it, decoding the whole two minutes didn't fit after generating them.

The takes in `requests/`, in the episode's order:

| Take | What changes |
|---|---|
| `4-moss-q4k-one-pass` | MOSS-TTSD on the whole passage. It lost the conversation about a minute in, twice |
| `5-drama3-small` | Drama 3 small, the runtime's own settings, streaming |
| `6-drama3-small-tagged` | the passage with tags for laughs and sighs |
| `7-moss-q4k-one-pass`, `7-moss-q4k-part1` to `part3` | MOSS-TTSD with the new voices, in one pass and in the three parts that were joined |
| `8-drama3-small`, `8b-drama3-small-cleaned` | Drama 3 small with the new voices, then the cleaned lines |
| `8c-drama3-small-one-piece` | the whole passage as one piece (below) |
| `8d-drama3-small-one-piece-conversational-clip` | her voice from a clip with replies and questions in it |
| `8d-drama3-small-one-piece-emphasis` | the same, with 28 places marked for stress: the take we picked |
| `8d-drama3-small-one-piece-emphasis-hooks` | the same plus four stage directions |

**One piece.** By default the audio.cpp server cuts your text into pieces of up to 128 characters, and each piece hears only the voice clips and two earlier pieces. Set the piece size very large (`"text_chunk_size": 100000` in the request) and the cutting stops, so the model hears everything it has already said. Takes 8c onward do that, with `"max_tokens": 3500`. On Drama 3 small the server also runs in streaming mode (`"mode": "streaming"` in the server config), which decodes a few frames at a time: in offline mode, decoding one long piece ran out of card memory.

VibeVoice and SoulX-Podcast ran on their own code, not audio.cpp: `run_vibevoice.py` and `run_soulx.py` make the same calls as each project's own demo, with the voices given as paths, and write the timing and card memory to a JSON file. Install each project as its README says.

## Run it on Colab

The Colab takes ran in a terminal on an L4 runtime, not in a notebook. Copy this folder's `colab-l4/` to `/content/run`, its `requests/` to `/content/in`, and your voice clips to `/content/refs` with a `refs.json` like `refs.example.json` (MOSS-TTSD reads the clips' words from it). Then:

```
cd /content
bash run/run.sh setup      # audio.cpp + the complete Drama 3, and MOSS-TTSD's environment and weights, side by side
bash run/run.sh drama      # 13a to 13f
bash run/run.sh moss       # 14a to 14c
```

Each take writes `/content/out/<take>.wav`, a JSON record and an `nvidia-smi` trace. The complete Drama 3 ran with everything else matched to the runs at home: the same seed, the same text, the same clips and the same piece settings. MOSS-TTSD ran in bf16 with the maker's own app code, with its audio tokenizer on the processor (`CODEC_ON_CPU=1`), since beside the model it didn't fit the L4. In the episode, 13a and 13b shared one server start, and the script here starts the server once per take.

Colab shows what the runtime costs in compute units an hour in its *Resources* panel. It doesn't hand that number to the code. Ours was 2.33 an hour, and our units are the account balance before and after.

## Through the API

`api/9-gemini-two-hosts.request.json` is trial 9 as it was sent: Gemini 3.8 Flash TTS, the cleaned passage as a list of turns with a voice on each (Sulafat for host A, Zubenelgenubi for host B), the direction in `instructions`, and PCM back. The script's `[laughs]` and `[sighs]` became `<laugh>` and `<sigh>`, the way Google's speech guide writes sounds. Our requests went through an API gateway that passes speech to Google by way of OpenRouter, so this body is in that OpenAI-style speech format, not Google's own Gemini API format, and sending it anywhere else was not tested.

The guide's only documented way to stress a word is capitals, so for trial 12d the words the original leans on were written in capitals, with the direction in `api/12d-instructions.txt`. For example: "It all begins with a nineteen point four kilohertz audio signal, which is FASCINATING".

## The script writer

`chain/` writes a two-host script from a long document in passes, the order Google has described for NotebookLM's own scripts: an outline, a revised outline, the script, a critique, a revision from the critique, and a last pass that adds the ums and the banter. It adds one check of its own at the end: every factual claim in the closing segment has to come with an exact quote from the source, and code searches the source for it. `chain/README.md` covers each pass and the lint.

```
cd ep02-two-host-podcast/behind-the-scenes
python3 chain/chain.py your-document.md --minutes 15 --out episodes/your-document
```

By default it calls Claude Code's headless mode (`claude -p`), which uses the subscription the machine is signed in to. Set `PODCAST_LLM_CMD` to any command that reads a prompt on stdin and prints the reply to use another model. Our fifteen-minute script took 31 calls to Claude Opus 5.5, about 23 minutes of model time, plus 2 calls to score it.

## The processor read

`processor/podcast.py` reads an `A:` / `B:` script one sentence at a time with Phonon on the processor, Harper for host A and Miles for host B, with a short silence between sentences. It is the file that read trial 15a on 28 November.

```
python3 -m venv phonon && phonon/bin/pip install -r processor/requirements.txt
phonon/bin/python processor/podcast.py script.txt out/
```

## The whole episode

The episode's last comparison is the original's whole 59-minute episode, word for word, voiced again with both voices cloned from it: on the 3060 with Drama 3 small and the settings of the take we picked, and on the L4 with the complete Drama 3. It went in as 25 pieces cut at turn boundaries, each at most 150 seconds of the original. Its text and clips are the original's, so its files aren't here.

## Our results

`results/our-takes.csv` has one row for every card take and API take of the two-minute trials, from each run's own stats file: 31 card runs at home on 24 and 25 November, 9 takes on the L4, the four API takes, and the three card takes of trial 15 on 28 November.

What the two-minute trials took, as the episode shows it:

| | Takes | Time | Card memory, peak | Energy (card only) | Colab units | Dollars |
|---|---|---|---|---|---|---|
| At home, RTX 3060 12 GB | 31 runs: 24 usable, 7 failed; plus 3 reads on the processor | 38.4 min generating | 11,839 MiB | 75.6 Wh over 28 runs | – | $0 (electricity not priced) |
| Rented, Colab L4 24 GB | 9 | 17.0 min generating; machine on about 32 min | 20,324 MiB | about 19.0 Wh | 1.25 | about $0.15 |
| API, Gemini 3.8 Flash TTS | 4 two-host takes, 18 voice samples | 1.3 min of requests for the 4 takes | – | not reported | – | about $0.18 |
| The script, Claude Opus 5.5 | 31 calls, plus 2 to score it | about 23 min | – | – | – | on the subscription |

Three of the home runs (trials 1 to 3) have no power trace, and one run (trial 4, turns 13 to 24 on their own) is in the totals but its stats file was replaced by the next run, so its row in the CSV is empty. Dollars on Colab are units at $0.1179 each. The whole episode took about 39 minutes of generating at home, and 74 minutes, 3.17 units, about $0.37 on the L4.

One two-minute take three ways, the same cleaned passage:

| | Generating | Audio | Card memory, peak | Energy | Money |
|---|---|---|---|---|---|
| 8c, Drama 3 small, RTX 3060 | 58.0 s | 114.6 s | 11,147 MiB | 2.17 Wh | none |
| 13c, the complete Drama 3, Colab L4 | 89.0 s | 145.9 s | 20,072 MiB | 1.74 Wh | about 0.06 units for its generating time |
| 9, Gemini 3.8 Flash TTS | 21.7 s for the request | 125.3 s | – | – | $0.0284 |

## The CSV, column by column

| Column | What it is |
|---|---|
| `date` | The day the take was made |
| `trial` | The trial's number in the episode |
| `what` | What the take was, in words |
| `model`, `build` | The model, and the files or code it ran from |
| `card`, `place` | The card, and `home`, `colab` or `api` |
| `passage` | The file in `passage/` it read |
| `voices` | The voice clips it cloned, or the stock voices |
| `pieces` | `128-character pieces`, `one piece`, `one pass`, `three takes joined` or `one request` |
| `seed` | The seed |
| `result` | `kept`, `failed` (no audio) or `broke` (audio, but the conversation stopped) |
| `load_seconds` | Starting the server and loading the model |
| `generate_seconds` | The request, from sending it to the audio coming back |
| `audio_seconds` | The length of the audio |
| `card_mib_peak` | The card's memory in use at its highest, the whole card, in MiB |
| `watts_avg`, `watts_peak` | The card's average and highest power draw over the run |
| `watt_hours` | The card's energy for the run |
| `request_seconds`, `cost_usd` | For the API: the request's time and its charge |
| `note` | Anything else |

## How our numbers were measured

**Time** is the run's own clock: the server start until the model answered for loading, and the speech request from sending to the audio coming back for generating.

**Card memory and power** come from `nvidia-smi`, read every half second through loading and generation. Card memory is the whole card. **Watt-hours** add up each power reading times the time to the next reading. It's the graphics card's own reading, so it leaves out the rest of the computer, and it isn't power at the wall.

**On Colab**, units are the account balance before and after: the L4 used 1.23 of the 1.25, and a machine with no card used to check the installs used 0.02. Most of the 1.23 went on the machine's set-up and idle time, not on generating.

**Through the API**, each charge is the account balance before and after. The gateway settles a speech charge on the account's next request, so the last take's charge is estimated from its length: 25 audio tokens a second at $9 per million.

## Files

| | |
|---|---|
| `passage/` | The two-minute script, as each model was sent it |
| `home-3060/setup.sh` | Downloads audio.cpp v0.9.6 and the two models, hash-checked |
| `home-3060/run.sh` | Runs one take and measures it |
| `home-3060/requests/` | Each home take's server config and request, as sent |
| `home-3060/run_audiocpp.py`, `gpu_trace.sh` | Start the server, send the request, and sample the card |
| `home-3060/run_vibevoice.py`, `run_soulx.py` | The VibeVoice and SoulX-Podcast runners |
| `colab-l4/` | The Colab scripts, and each Colab take's config and request |
| `api/` | The API request for trial 9, and trial 12d's direction |
| `chain/` | The script writer: the passes, their prompts, the lint |
| `SCHEMA.md` | The script format the chain writes |
| `processor/` | The one-sentence-at-a-time read with Phonon |
| `results/our-takes.csv` | Our takes |

## Author

Code, prompts and numbers for [Weights & Watts](https://www.youtube.com/@WeightsWatts). The code is under the MIT License (see `LICENSE` at the top of the repository).
