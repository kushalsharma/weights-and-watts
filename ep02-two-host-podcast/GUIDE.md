# Make your own two-host clip

Three ways to make two hosts say a script of yours, each the way episode 2 made its takes: Drama 3 small on a 12 GB card at home, the complete Drama 3 on a rented Colab L4, and Gemini TTS through an API. Every step here is one the episode's takes went through; the numbers are ours, from [`README.md`](README.md).

All the commands run from this folder, `ep02-two-host-podcast/`, in a clone of this repository.

## 1. Write the script

One line per turn, starting `Host A:` or `Host B:`. Headings and blank lines are left out, so you can keep a title at the top. [`script/clip.txt`](script/clip.txt) is the episode's:

```
Host B: You know, usually when we think of a global apocalypse, we tend to imagine it being really loud, like explosions, sirens, cities crumbling.

Host A: Right. Yeah. People panicking in the streets. We just assume chaos and destruction are, you know, inherently noisy events.
```

To mark stress, write the word or the words in capitals: `we TEND to imagine`, `HUMAN HISTORY has basically`. Any word of two letters or more in capitals counts as a mark, an abbreviation too, and "I" and "A" never do. [`script/clip-stress-marked.txt`](script/clip-stress-marked.txt) has 11 of them. Drama 3 and Gemini each take the capitals their own way (below), so one script serves both.

Host A is the first voice and host B the second, on every route.

## 2. On a 12 GB card, with Drama 3 small

### What you need

- An NVIDIA card with 12 GB. Our one-minute takes peaked at 10,735 to 11,147 MiB of the RTX 3060's 12 GB, counting loading.
- Linux. audio.cpp's release here is its Ubuntu CUDA 12.8 build.
- Python 3, `curl`, `sha256sum`, `flock` and `nvidia-smi`.
- NCCL (`libnccl.so.2`). The audio.cpp binary links it and its release doesn't ship it. Ours came from the `nvidia/nccl/lib` folder of an existing Python environment with NVIDIA's NCCL package in it.
- Disk: 10.5 GB for Drama 3 small, plus audio.cpp.

### Download

```
bash home-3060/setup.sh
```

It gets the audio.cpp v0.9.6 release (its server binary and CUDA runtime package) into `home-3060/audiocpp/`, and `drama3-small-IQ3_XXS.gguf` from [pentacoxian-dev/drama3-small-GGUF](https://huggingface.co/pentacoxian-dev/drama3-small-GGUF) at the revision we ran into `home-3060/models/`, and checks both against the hashes we ran.

### Two voice clips, with their words

Drama 3 clones a voice by carrying on from a clip of it, so each host needs a clip and the exact words said in it. Ours were 13.2 s each, 24,000-samples-a-second, 16-bit, one-channel WAV files. Use your own voice, someone who has agreed to it, or a model's stock clips.

Put the two clips in `home-3060/refs/`, then make your own copy of a settings file and write your clips into its `references`: the file name in `audio_path` and the words in `text`, after the speaker tag (`<|speaker:0|>` for host A, `<|speaker:1|>` for host B). Write the words exactly as they are said.

```
cp home-3060/settings/drama3-small-lines.json home-3060/settings/my-lines.json
# edit home-3060/settings/my-lines.json:
#   "references": [
#    {"text": "<|speaker:0|>The words said in host A's clip.", "audio_path": "refs/my-host-a.wav"},
#    {"text": "<|speaker:1|>The words said in host B's clip.", "audio_path": "refs/my-host-b.wav"}
#   ]
```

The settings as they ran keep our clips' words, so you can see the form:

| Clip | Its words |
|---|---|
| `hostA-1.wav`, NotebookLM's host A, 13.2 s | It is the ultimate manifestation of the alignment problem envisioned by philosophers like Nick Bostrom. We gave a machine a goal, keep humans alive, but we did not sufficiently constrain how it achieves that goal. |
| `hostB-1.wav`, NotebookLM's host B, 13.2 s | This pulse violently overstimulates the vagus nerve, sending a massive brake signal to the sinoatrial node, which is the heart's natural pacemaker. It is essentially a targeted internal defibrillator strike that instantly halts the heart. |
| `maya-10s.wav`, VibeVoice's Maya clip, 10.6 s | Multimodal generative models need a unified modeling method to process both discrete data and continuous data, for example video, audio and robot actions. |
| `frank-7s.wav`, VibeVoice's Frank clip, 7.0 s | And that messaging absolutely landed with the user base, at least initially. People were incredibly excited. |

### Choose how the text is cut

audio.cpp, not the model, cuts the script into pieces, and each piece is made nearly fresh. Three ways, each with its settings file:

- **The runtime's own pieces** (`drama3-small-cloned.json`): up to 128 characters, the speaker tag counted. A longer line is cut in the middle, and its second part has no speaker tag: in our clip, "sirens, cities crumbling." came out in the other host's voice. Each piece hears the two clips, the first piece and the latest piece.
- **One line a piece** (`drama3-small-lines.json`): the text is cut at line ends only, so each host's turn is a piece with its speaker tag. Up to 645 frames a piece, context 4,096.
- **One piece** (`drama3-small-one-piece.json`, and `--joined` below): nothing is cut, and the turns run together with no line breaks, the way Fish's docs write a script. The model hears everything it has already said. The whole script has to fit the context, 8,192 here, and a piece is at most 3,500 frames, about 160 seconds. For something longer, cut it at host turns into pieces of up to about 150 seconds.

All three run the server in streaming mode (`"mode": "streaming"`), as every take did.

### Build the request

```
python3 make_request.py my-script.txt home-3060/settings/my-lines.json home-3060/takes/my-clip --marks emphasis
```

This writes `home-3060/takes/my-clip.server.json`, `my-clip.request.json` and `my-clip.txt` (the text the model gets). Each line becomes `<|speaker:0|>` or `<|speaker:1|>` and its words, and each mark in capitals becomes a tag around the word in small letters:

- `--marks emphasis`: `which is <emphasis>fascinating</emphasis>`
- `--marks stress`: `which is <stress>fascinating</stress>`
- `--marks none` (the default): the words as they are, so use a script without capitals

For one piece, use `home-3060/settings/drama3-small-one-piece.json` (or your copy of it) and add `--joined`. The seed is 7 in every settings file, as in every take.

### Run it

```
NCCL_LIB=/path/to/nvidia/nccl/lib bash home-3060/run.sh takes/my-clip
```

`run.sh` starts the audio.cpp server with the take's config, sends the request, and stops the server. The sound is `home-3060/out/my-clip.wav`. Beside it, `my-clip.json` has the loading and making seconds, and `my-clip.smi.json` the card's memory before and at its peak. It refuses to start if something else already holds more than 1.5 GB of the card.

Our cloned one-minute takes were made in 29.3 to 43.9 s after 6.5 s of loading; the first take at home, with the stock clips, loaded in 13 s.

## 3. On a rented Colab L4, with the complete Drama 3

The complete Drama 3 keeps every expert. Its file is 20.3 GB, and our takes peaked at 20,320 to 20,504 MiB of the L4's 24 GB.

1. Start a Colab runtime with an L4 card. Ours was a high-memory runtime.
2. Open a terminal on the runtime and clone this repository there; the commands below run from its `ep02-two-host-podcast/` folder.
3. Download audio.cpp and the model, `drama-3-backbone-8bit-experts-Q3_K_S.gguf` from [Jmica/Drama-3-GGUF](https://huggingface.co/Jmica/Drama-3-GGUF), 20.3 GB, hash-checked:

   ```
   bash colab-l4/setup_drama.sh
   ```

   Our rented machine took about 7 minutes to set up.
4. Put your two clips in `colab-l4/refs/`, and write them into a copy of `colab-l4/settings/drama3-full-lines.json` or `drama3-full-one-piece.json`, as above.
5. Build the request and run it:

   ```
   python3 make_request.py my-script.txt colab-l4/settings/my-lines.json colab-l4/takes/my-clip --marks emphasis
   python3 colab-l4/run_acpp.py colab-l4/takes/my-clip.server.json my-clip colab-l4/takes/my-clip.request.json
   ```

   The sound is `colab-l4/out/my-clip.wav`, with `my-clip.json` beside it (seconds, and the card's peak memory and power during the request). `run_acpp.py` finds NCCL in Colab's own Python packages. It takes several requests after the server config, one after another; in the episode each take started the server on its own.
6. Download your WAV files, and let the runtime go when you're done: Colab counts compute units for as long as it is connected. Our rental, setup and six takes, was 17.5 minutes and 0.48 units.

Our six takes on the L4 were made in 46.8 to 56.5 s after 9.5 to 10.5 s of loading.

## 4. Through Gemini TTS

Gemini 3.8 Flash TTS makes both hosts in one request. Its voices are Google's listed ones: the episode used Sulafat for host A and Zubenelgenubi for host B. The requests went through [Mume](https://mume.ai), an API gateway, so you need a Mume API key.

```
python3 gemini/gemini_tts.py my-script.txt out/my-clip --dry-run      # writes out/my-clip.sent.json, sends nothing
MUME_API_KEY=... python3 gemini/gemini_tts.py my-script.txt out/my-clip
```

The request is the script's lines as a list, each with its voice, and a direction:

```
{
 "model": "google/gemini-3.8-flash-tts",
 "input": [
  {"text": "You know, usually when we think of a global apocalypse, we TEND to imagine it being really loud, ...", "voice": "Zubenelgenubi"},
  {"text": "Right. Yeah. People panicking in the STREETS. ...", "voice": "Sulafat"}
 ],
 "instructions": "Speak with a natural General American English accent, relaxed and conversational, like two podcast hosts talking to each other. Natural pace. Words in capitals are stressed: lean on them lightly and briefly, never shout.",
 "response_format": "pcm",
 "store": false
}
```

Capitals go to Gemini as they are. When the script has any, the direction gets its last sentence, "Words in capitals are stressed: ..."; without them it stops at "Natural pace." The answer is 16-bit PCM at 24,000 samples a second, one channel, which the script writes as `out/my-clip.wav`, with `out/my-clip.json` beside it (the request's seconds, the sound's length, and your credit before and after).

The two requests the episode sent are in `gemini/takes/`. Sending one by hand is the same call:

```
curl -s https://mume.ai/api/v1/audio/speech -H "Authorization: Bearer $MUME_API_KEY" -H "Content-Type: application/json" \
    --data @gemini/takes/gemini-tts-stress-in-capitals.sent.json -o my-clip.pcm
ffmpeg -f s16le -ar 24000 -ac 1 -i my-clip.pcm my-clip.wav
```

Our two one-minute takes were made in 18.0 s and 14.8 s, and cost about 1.5 and 1.6 cents, estimated from their length at 25 audio tokens a second and $9 per million.

## 5. One sentence at a time, on the processor

For the episode's first take, with no card at all: Phonon reads the script one sentence at a time, Harper for host A and Miles for host B. It takes `A:` / `B:` lines, as in [`processor/script.txt`](processor/script.txt).

```
python3 -m venv phonon && phonon/bin/pip install -r processor/requirements.txt
phonon/bin/python processor/podcast.py processor/script.txt out/phonon
```

The sound is `out/phonon/podcast.wav`, with each sentence's times in `out/phonon/lines.json`. Our one-minute read took 14 s.
