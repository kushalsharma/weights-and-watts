# Episode 2: Fish Audio Drama 3 on a 12 GB RTX 3060, a two-host podcast like NotebookLM's

Watch the episode: coming soon <!-- VIDEO LINK: replace "coming soon" with the episode's YouTube URL (https://www.youtube.com/watch?v=…) -->

NotebookLM turns a document into two hosts talking it through. The episode takes one minute of its two hosts, the opening of an Audio Overview of the series bible for our science-fiction series *The Echo of Lazarus*, and makes that minute again with the same lines: on the processor, on a 12 GB RTX 3060 at home, on a 24 GB card rented on Colab, and through Gemini TTS. Every take says the same nine lines, so you can hold each one up against the original.

Everything here is what you need to redo every take on your own card, on a rented Colab L4, or through Gemini TTS, and to hold your numbers up against ours: the clip's script, the exact settings and request each take was sent with, the text as sent, and the scripts that ran. To make a clip of your own, follow [`GUIDE.md`](GUIDE.md).

There is no audio and there are no model weights in this folder. The setup scripts fetch the weights from their makers' pages, and the voices are the ones you bring.

The earlier trials that led to this cut (five open models, a script writer, a two-minute passage) are in [`behind-the-scenes/`](behind-the-scenes/).

## The routes

| | Route | What ran | Card |
|---|---|---|---|
| 1 | At home, on the processor | Phonon, one sentence at a time, two stock voices | none |
| 2 | At home, on the graphics card | Drama 3 small through audio.cpp v0.9.6, eight takes: stock voices, NotebookLM's two hosts cloned, three ways of cutting the text, and stress marks | RTX 3060, 12 GB |
| 3 | Through an API | Gemini 3.8 Flash TTS through Mume, both hosts in one request, without and with stress in capitals | none of ours |
| 4 | Rented, on Colab | The complete Drama 3 through audio.cpp v0.9.6, the same six settings as the cloned takes at home | NVIDIA L4, 24 GB |

Then a new clip: two lines from later in NotebookLM's 59-minute episode, from earlier full-length runs at home and on the L4 (see [A new clip](#a-new-clip)).

## The models

| Model | Made by | Model page | The files the episode ran |
|---|---|---|---|
| Phonon | Gradium | [github.com/gradium-ai/xn-ptts](https://github.com/gradium-ai/xn-ptts), voices at [huggingface.co/gradium/phonon-voices](https://huggingface.co/gradium/phonon-voices) | the `ptts` Python package, version 0.7.1, English, stock voices Harper and Miles |
| Drama 3 | Fish Audio | [huggingface.co/fishaudio/drama-3](https://huggingface.co/fishaudio/drama-3): 41.5 GB, 35.9 billion parameters | see the two builds below |
| Drama 3 small | a community build of Drama 3 | [huggingface.co/pentacoxian-dev/drama3-small-GGUF](https://huggingface.co/pentacoxian-dev/drama3-small-GGUF) | `drama3-small-IQ3_XXS.gguf`, about 3 bits a weight, 10.5 GB, revision `4a3078e885344bb9b24d511cec389d2726854d15`, SHA-256 `97d773973d756141a65432b08de76fd4bedbb44e8b98805755130e02d7fe2561` |
| The complete Drama 3 | a community build of Drama 3, every expert kept | [huggingface.co/Jmica/Drama-3-GGUF](https://huggingface.co/Jmica/Drama-3-GGUF) | `drama-3-backbone-8bit-experts-Q3_K_S.gguf`, 20.3 GB, revision `060acc8e5d9e5d16baf647c775dfe1a1438f5f35`, SHA-256 `c3f86b7e831e05769f21561950d6604d48edda684aa123b7ca763314fc5a6223` |
| audio.cpp | 0xShug0 | [github.com/0xShug0/audio.cpp, release v0.9.6](https://github.com/0xShug0/audio.cpp/releases/tag/v0.9.6) | the runtime for both Drama 3 builds, at home and on Colab: the release's Ubuntu CUDA 12.8 server binary (`audio-v0.9.6-bin-ubuntu-x64-cuda12.8-colab.tar.gz`) and its CUDA runtime package |
| Gemini 3.8 Flash TTS | Google | Google's speech generation guide, [aistudio.google.com/docs/speech-generation](https://aistudio.google.com/docs/speech-generation) | hosted, as `google/gemini-3.8-flash-tts` through [Mume](https://mume.ai), an API gateway; listed voices Sulafat and Zubenelgenubi |

Sizes are as Hugging Face lists them, in decimal GB. The model files come under their makers' own licences, which are on each model page; the setup scripts download each Drama 3 build's `LICENSE` and `NOTICE` beside it. Gemini TTS is a hosted service, used under Google's and Mume's terms. The MIT licence in this repository covers our code only.

## The clip

[`script/clip.txt`](script/clip.txt) is the minute as NotebookLM's hosts said it, nine lines, written `Host A:` / `Host B:`. Host B speaks first.

[`script/clip-stress-marked.txt`](script/clip-stress-marked.txt) is the same with 11 words and phrases written in capitals as stress marks: TEND, STREETS, HUMAN HISTORY, ARCHITECTURE, DOOMSDAY, GOES, CREATED, EXTINCTION-LEVEL, NINETEEN, FASCINATING and NINETY-EIGHT.

### The voices

Drama 3 clones a voice from a short clip and the exact words said in it. The clips aren't shared, since this repository carries no audio; their words are, in the settings files and in [`GUIDE.md`](GUIDE.md). Bring your own: your own voice, someone who has agreed to it, or a model's stock clips.

| Clip | What it was | Length | Used by |
|---|---|---|---|
| `maya-10s.wav` (host A), `frank-7s.wav` (host B) | from the Maya and Frank voice clips VibeVoice ships | 10.6 s and 7.0 s | the stock-voices take at home |
| `hostA-1.wav` (host A), `hostB-1.wav` (host B) | NotebookLM's two hosts | 13.2 s each | every cloned take at home |
| `host-a.wav`, `host-b.wav` | the same two clips as `hostA-1.wav` and `hostB-1.wav`, under the names the Colab runs used | 13.2 s each | every take on the L4 |

All of them were 24,000-samples-a-second, 16-bit, one-channel WAV files. Host A is `<|speaker:0|>` and the first clip; host B is `<|speaker:1|>` and the second.

## How each take was made

All the takes were made on 30 November 2026.

**Phonon.** [`processor/podcast.py`](processor/podcast.py) reads an `A:` / `B:` script one sentence at a time on the processor, Harper for host A and Miles for host B, with 0.28 s of silence between sentences and 0.42 s between hosts, or 0.22 s next to a line of four words or fewer. [`processor/script.txt`](processor/script.txt) is the clip in that form. The reader is the file that read the take, less one line that pointed its model cache at a folder on our machine.

**Drama 3, at home and on Colab.** For each take the audio.cpp server is started with the take's config, sent one request to `/v1/audio/speech`, and stopped. The request carries the text, the seed (7) and the two voice clips with their words. The text is the script's lines, each starting with its host's speaker tag. Sampling is the runtime's defaults, the server runs in streaming mode, and no expert layers are kept on the processor (`"fish_drama3.cpu_expert_layers": 0`). What changes from take to take:

| Setting | 128-character pieces | One line a piece | One piece |
|---|---|---|---|
| How the text is cut | the runtime's own: pieces of up to 128 characters, the speaker tag counted | at line ends, so each host's turn is a piece | not cut: the whole script is one piece |
| The turns | each on its own line | each on its own line | run together with no line breaks, as Fish's docs write them |
| In the request (`options`) | nothing added | `"text_chunk_mode": "endline"`, `"text_chunk_size": 100000` | `"text_chunk_size": 100000` |
| Most frames a piece (`max_tokens`) | 645 | 645 | 3500 |
| Context length | 4096 | 4096 | 8192 |
| Settings file | `drama3-small-stock.json`, `drama3-small-cloned.json` | `drama3-small-lines.json`, `drama3-full-lines.json` | `drama3-small-one-piece.json`, `drama3-full-one-piece.json` |

With the runtime's own pieces, a line longer than 128 characters is cut in the middle, and the second part has no speaker tag. In this clip the first line is cut after "explosions," at 126 characters, and the next piece, "sirens, cities crumbling.", came out in the other host's voice. Each piece hears the two voice clips, the first piece and the latest piece, and has its own seed.

**Stress marks.** For Drama 3, each word or phrase in capitals went in as an `<emphasis>` or a `<stress>` tag around the word in small letters, with its first letter kept as a capital at the start of a sentence: "which is `<emphasis>fascinating</emphasis>`". For Gemini, the capitals were sent as they are, and the direction gained a sentence about them.

**Gemini TTS.** One request to Mume's `/audio/speech` with model `google/gemini-3.8-flash-tts`, the nine lines as a list each with its voice (Sulafat for host A, Zubenelgenubi for host B), the direction in `instructions`, `"response_format": "pcm"` and `"store": false`. The answer is 16-bit PCM at 24,000 samples a second, one channel. The direction:

> Speak with a natural General American English accent, relaxed and conversational, like two podcast hosts talking to each other. Natural pace.

and with the stress marks, the same plus:

> Words in capitals are stressed: lean on them lightly and briefly, never shout.

### The files for every take

| Take | Folder | Built from |
|---|---|---|
| Phonon, stock voices, one sentence at a time | `processor/script.txt` | `script/clip.txt` |
| Drama 3 small, stock voices, 128-character pieces | `home-3060/takes/drama-3-small-stock-voices-128-character-pieces.*` | `clip.txt`, `drama3-small-stock.json` |
| Cloned voices, 128-character pieces | `home-3060/takes/cloned-voices-128-character-pieces.*` | `clip.txt`, `drama3-small-cloned.json` |
| One line a piece | `home-3060/takes/one-line-a-piece.*` | `clip.txt`, `drama3-small-lines.json` |
| One piece | `home-3060/takes/one-piece.*` | `clip.txt`, `drama3-small-one-piece.json`, turns run together |
| One piece, `<emphasis>` / `<stress>` | `home-3060/takes/one-piece-emphasis.*`, `one-piece-stress.*` | `clip-stress-marked.txt`, `drama3-small-one-piece.json`, turns run together |
| One line a piece, `<emphasis>` / `<stress>` | `home-3060/takes/one-line-a-piece-emphasis.*`, `one-line-a-piece-stress.*` | `clip-stress-marked.txt`, `drama3-small-lines.json` |
| Gemini TTS, no stress marks | `gemini/takes/gemini-tts-no-stress-marks.sent.json` | `clip.txt` |
| Gemini TTS, stress in capitals | `gemini/takes/gemini-tts-stress-in-capitals.sent.json` | `clip-stress-marked.txt` |
| Complete Drama 3, the six settings | `colab-l4/takes/complete-*.*` | the same scripts, `drama3-full-one-piece.json` and `drama3-full-lines.json` |

Each Drama 3 take has three files: `.server.json` (the server's config), `.request.json` (the request) and `.txt` (the text as sent, the request's `input`). They were written by [`make_request.py`](make_request.py), which builds them the way the takes were built, and they match the takes' records with these differences:

- **Folders.** Our machines' paths to the model and the voice clips are replaced by paths inside this folder: `models/...` and `refs/...`, relative to `home-3060/` or `colab-l4/`. The runners make them absolute before the server gets them.
- **Layout.** The request files are laid out over several lines; the JSON in them is the same.
- **Three texts rebuilt.** For eleven of the fourteen Drama 3 takes, the take's record keeps the text as sent, and the `.txt` here is identical to it, byte for byte. The record of the first three takes at home (stock voices with 128-character pieces, cloned voices with 128-character pieces, and one line a piece) doesn't keep it. Their `.txt` is the clip put through the same code with each turn on its own line. One line a piece cuts at line ends, so its turns must have been on their own lines; for the two 128-character takes, that the turns were on their own lines is our reading of the code, not a record.
- **Phonon.** The record doesn't keep the Phonon take's script file either; `processor/script.txt` is the clip written the way the code writes it for the reader, one `A:` or `B:` line per turn.

The two Gemini requests in `gemini/takes/` are identical to the requests as sent, byte for byte.

## Our results

Every take's settings and measured facts are in [`results/takes.csv`](results/takes.csv). In the tables, "Made in" is the request alone, "Loading" is starting the server until the model answered, and "Card memory, peak" is the whole card. "The film plays" is the stretch of each take the episode plays: the clip's last two exchanges.

NotebookLM's original is 1:00 long; the film plays it from 38.5 s in, for 21.8 s.

**On the processor at home**

| Take | Sound made | Made in | Card | The film plays |
|---|---|---|---|---|
| Phonon, stock voices, one sentence at a time | 73.7 s | 14 s | none | 50.1 s in, 23.6 s |

**Drama 3 small on the RTX 3060, 12 GB**

| Take | Voices | Stress marks | Sound made | Made in | Loading | Card memory, peak | The film plays |
|---|---|---|---|---|---|---|---|
| Stock voices, 128-character pieces | stock clips | none | 72.6 s | 45.1 s | 13 s | 10,735 MiB | 49.7 s in, 22.9 s |
| Cloned voices, 128-character pieces | cloned | none | 65.4 s | 43.9 s | 6.5 s | 10,963 MiB | 42.7 s in, 22.7 s |
| One line a piece | cloned | none | 64.1 s | 39.4 s | 6.5 s | 10,963 MiB | 43.6 s in, 20.5 s |
| One piece | cloned | none | 60.3 s | 31.3 s | 6.5 s | 11,147 MiB | 39.0 s in, 21.3 s |
| One piece, `<emphasis>` | cloned | `<emphasis>` | 56.1 s | 29.3 s | 6.5 s | 11,147 MiB | 36.9 s in, 19.0 s |
| One piece, `<stress>` | cloned | `<stress>` | 61.3 s | 31.8 s | 6.5 s | 11,147 MiB | 39.0 s in, 22.4 s |
| One line a piece, `<emphasis>` | cloned | `<emphasis>` | 69.4 s | 42.4 s | 6.5 s | 10,963 MiB | 46.8 s in, 22.7 s |
| One line a piece, `<stress>` | cloned | `<stress>` | 65.8 s | 40.4 s | 6.5 s | 10,963 MiB | 41.7 s in, 24.1 s |

**Gemini 3.8 Flash TTS through Mume**

| Take | Sound made | Made in | Credit used | Charge estimated from length | The film plays |
|---|---|---|---|---|---|
| No stress marks | 66.7 s | 18.0 s | $0.0130 so far | $0.015 | 43.9 s in, 22.6 s |
| Stress in capitals | 72.4 s | 14.8 s | $0.0154 so far | $0.0163 | 47.9 s in, 24.2 s |

"So far" because the gateway settles a speech charge on the account's next request, so the drop in credit around a take may not hold its whole charge. The estimate is the sound's length at 25 audio tokens a second and $9 per million.

**The complete Drama 3 on a rented Colab L4, 24 GB**

| Take | Stress marks | Sound made | Made in | Loading | Card memory, peak | The film plays |
|---|---|---|---|---|---|---|
| One piece | none | 76.0 s | 46.8 s | 10.5 s | 20,504 MiB | 49.5 s in, 26.4 s |
| One piece, `<emphasis>` | `<emphasis>` | 78.1 s | 48.6 s | 9.5 s | 20,504 MiB | 52.0 s in, 26.0 s |
| One piece, `<stress>` | `<stress>` | 80.6 s | 50.7 s | 9.5 s | 20,504 MiB | 53.0 s in, 27.1 s |
| One line a piece | none | 72.6 s | 51.3 s | 9.5 s | 20,320 MiB | 47.5 s in, 25.1 s |
| One line a piece, `<emphasis>` | `<emphasis>` | 80.4 s | 56.5 s | 9.5 s | 20,320 MiB | 53.6 s in, 26.8 s |
| One line a piece, `<stress>` | `<stress>` | 78.8 s | 54.5 s | 9.5 s | 20,320 MiB | 51.9 s in, 27.0 s |

All six cloned NotebookLM's hosts, with everything else matched to the takes at home: the same seed, the same text, the same clips and the same piece settings.

## A new clip

At the end, the episode plays turns 99 and 100 of NotebookLM's 59:10 episode, cut the same way from its original and from our two full-length runs of it:

> **Host A:** But let's go back to the tactical reality of this. If the weapon is in the air, hidden in sound waves, how do you even fight it? You can't punch a sound wave.
>
> **Host B:** You don't fight it easily, and that's the core tension of the narrative. The characters have to figure out how to break the hive link locally and temporarily just to survive the next room.

| | From | Starts | Length |
|---|---|---|---|
| NotebookLM, the original | its own episode | 655.88 s in | 19.38 s |
| Drama 3 small, RTX 3060 | our full-length run at home | 645.9 s in | 17.35 s |
| Complete Drama 3, Colab L4 | our full-length run on the L4 | 780.53 s in | 23.48 s |

The two full-length runs were made on 27 November 2026: the episode in 25 pieces of up to 150 s each, each piece sent whole, host clips from that episode, 658 stress marks measured from the original's sound, seed 7. Their text and clips are the original's, so their files aren't in this folder. The earlier trials' README in [`behind-the-scenes/`](behind-the-scenes/README-earlier-cut.md) says more about those runs.

## What it took

What one minute of two hosts took, at each route's best settings, as the episode shows it:

| Route | Time | Card memory | Energy | Power cost | Cost |
|---|---|---|---|---|---|
| Phonon · processor at home | 14 s | no card | — | — | own machine |
| Drama 3 small · RTX 3060 | 42 s | 10.7 GB | 1.5 Wh | $0.0002 | own machine |
| Complete Drama 3 · Colab L4 | 57 s | 19.8 GB | 1.1 Wh | $0.0002 | 0.48 units |
| Gemini TTS · through Mume | 15 s | at Google | — | — | under 2 cents |

- **Time** is the making alone. Loading was 6.5 s at home and 9.5 s on Colab, and the rented machine's setup about 7 minutes. The Drama 3 rows are the one-line-a-piece `<emphasis>` takes (42.4 s with 10,963 MiB at home, 56.5 s with 20,320 MiB on the L4), and the Gemini row is the stress-in-capitals take (14.8 s).
- **Card memory** is the take's peak, in GB of 1,024 MiB.
- **Energy** is the average card power of earlier traced runs on the same card and model, times the making time. On the 3060: 123.6 W, from the 9 traced runs of the earlier trials 8 to 8d (21.70 Wh over 632.1 s), times 42.4 s, 1.46 Wh. On the L4: 71.2 W, the 6 runs of the earlier trial 13 weighted by their 577.6 s of generating, times 56.5 s, 1.12 Wh. Those runs are in `behind-the-scenes/results/our-takes.csv`. The records of this cut's takes hold no power readings, and the processor's and Google's energy were never measured.
- **Power cost** is that energy with electricity at $0.15 per kWh.
- **0.48 compute units** is Colab's reading when the machine was let go, for the whole 17.5-minute rental: setup and the six takes.
- **Gemini** is the credit before and after: about 1.6 cents for 72 s of sound.

## The hardware

| | At home | Colab |
|---|---|---|
| Card | NVIDIA GeForce RTX 3060, 12 GB | NVIDIA L4, 24 GB |
| Processor and memory | Intel Core i9-9900X, 53 GB | Colab's high-memory runtime |
| System | Linux, NVIDIA driver 595.99.02 | Colab's |
| Rented for | | 17.5 minutes, 0.48 compute units |

## How our numbers were measured

**At home**, each take ran under `home-3060/gpu_job.sh`, which reads the card's memory with `nvidia-smi` once a second from the server's start to its stop, so the peak covers loading as well as making. `run_audiocpp.py` times loading from starting the server until it answers, and making from sending the request until the audio came back. The Phonon read was timed around the whole run of the reader.

**On Colab**, `colab-l4/run_acpp.py` times the same two things, and `gpu_sampler.py` reads the card's memory and power with `nvidia-smi` every half second; a take's peak is from the readings during its request.

**Through the API**, the time is the request from sending it to the sound coming back, and the credit is read from Mume's `/credits` before and after.

**Card memory** is the whole card, so it includes anything else using it.

## Redo it

[`GUIDE.md`](GUIDE.md) is the step-by-step version, for a clip of your own. To redo the episode's takes exactly, from a clone of this repository:

```
cd ep02-two-host-podcast

# At home, on a 12 GB card
bash home-3060/setup.sh                                    # audio.cpp v0.9.6 and Drama 3 small, hash-checked
# put hostA-1.wav and hostB-1.wav in home-3060/refs/ (maya-10s.wav and frank-7s.wav for the stock-voices take)
NCCL_LIB=/path/to/nvidia/nccl/lib bash home-3060/run.sh takes/one-line-a-piece-emphasis

# On a Colab L4, in a terminal on the runtime
bash colab-l4/setup_drama.sh                               # audio.cpp v0.9.6 and the complete Drama 3, hash-checked
# put host-a.wav and host-b.wav in colab-l4/refs/
python3 colab-l4/run_acpp.py colab-l4/takes/complete-one-line-a-piece-emphasis.server.json one-line-emphasis \
    colab-l4/takes/complete-one-line-a-piece-emphasis.request.json

# Gemini TTS through Mume
MUME_API_KEY=... python3 gemini/gemini_tts.py script/clip-stress-marked.txt out/gemini-stress

# Phonon on the processor
python3 -m venv phonon && phonon/bin/pip install -r processor/requirements.txt
phonon/bin/python processor/podcast.py processor/script.txt out/phonon
```

The clips' words in the settings are ours; with your own clips, write your clips' words into the settings file and build the take again with `make_request.py` (see the guide). In the episode each Colab take started the server on its own, as each line above does.

`setup.sh`, `gpu_job.sh`, `run_audiocpp.py`, `setup_drama.sh`, `run_acpp.py`, `gpu_sampler.py` and `podcast.py` are the scripts that ran, with our machines' folders made folders inside this one. Three are new: `home-3060/run.sh` is the command line our production tool ran each take at home with, as a script; `make_request.py` and `gemini/gemini_tts.py` do in Python what that tool's code did, and what they write matches the takes' records as said above. All of them were checked for syntax and run against a stand-in server and a stand-in gateway; they were not run on a card again.

## Files

| | |
|---|---|
| `GUIDE.md` | Make your own two-host clip, step by step |
| `script/` | The clip, plain and stress-marked |
| `make_request.py` | Builds a Drama 3 take's config, request and text from a script and a settings file |
| `processor/` | The one-sentence-at-a-time read with Phonon, and the clip in its form |
| `home-3060/setup.sh` | Downloads audio.cpp v0.9.6 and Drama 3 small, hash-checked |
| `home-3060/run.sh`, `gpu_job.sh`, `run_audiocpp.py` | Run one take: start the server, send the request, read the card |
| `home-3060/settings/` | The four settings the takes at home ran with |
| `home-3060/takes/` | Each take at home: config, request and text as sent |
| `colab-l4/setup_drama.sh` | Downloads audio.cpp v0.9.6 and the complete Drama 3 on the L4, hash-checked |
| `colab-l4/run_acpp.py`, `gpu_sampler.py` | Run takes on the L4 and read the card |
| `colab-l4/settings/`, `colab-l4/takes/` | The two settings and the six takes on the L4 |
| `gemini/gemini_tts.py` | Builds and sends a Gemini TTS request through Mume |
| `gemini/takes/` | The two Gemini requests as sent |
| `results/takes.csv` | Every take's settings and measured facts |
| `behind-the-scenes/` | The earlier trials that led to this cut |

## Author

Code, settings and numbers for [Weights & Watts](https://www.youtube.com/@WeightsWatts). The code is under the MIT License (see `LICENSE` at the top of the repository).
