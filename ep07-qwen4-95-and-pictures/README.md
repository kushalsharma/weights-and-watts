# Episode 7: Qwen4 at 95 tokens a second, now with pictures

Watch the episode: https://youtu.be/tj26xfH4AfY

[Episode 6](../ep06-qwen4-three-times-faster/) took Qwen4-35B-A3B on an RTX 3060 with 12 GB from 25 tokens a second
to 74, on Strata. This episode goes back to the same box and the same 4-bit files. It switches on Strata's draft
layer, runs the same model on Ollama, gives all three engines the same coding job, turns on pictures, lends half the
card to a picture model, and asks Qwen4 to test that picture model and then make a 50-second film with it. Sonnet 5.5
did the same film job, for scale.

| Part | What we measured | Result |
|---|---|---|
| Draft layer | Writing code on Strata at 32K, without and with the draft layer (`--mtp on`) | 74.1 to 95.7 tokens a second |
| Draft layer | Writing a 400-word story, the same | 73.0 to 84.0 |
| Draft layer | Writing after a 91,437-token prompt, at 128K | 69.2 to 87.7 |
| Draft layer | What it costs | 931 MiB of the card: 472 fewer experts on it (3,613 to 3,141) |
| Ollama | 0.40.14, as installed | Does not load Qwen4 |
| Ollama | 0.40.21 as it starts | Picks a 4,096-token context and refuses our 4,140-token prompt |
| Ollama | 0.40.21, 32K context, 4,096 batch | Reads 17K tokens at 1,029 a second, writes code at 33.9 |
| One job, three engines | Writing speed over the calculator job | Ollama 34.2, llama.cpp 40.2 and 35.5, Strata 91.5 |
| One job, three engines | Energy per 1,000 tokens written | Ollama 1.40 Wh, llama.cpp 1.16 and 1.17, Strata 0.77 |
| One job, three engines | Wall time | Ollama 11 min 45 s, llama.cpp 2 min 12 s and 8 min 12 s, Strata 2 min 19 s. One run each, and the model's thinking varies from run to run, so these do not rank the engines |
| Pictures in | Six picture questions with known answers | 5 of 6 right. It missed a line number in small text (331, it said 131) |
| Pictures in | Text speed with pictures on | 84.0 story and 96.5 code, against 84.0 and 95.7 with pictures off |
| Pictures in | A calculator rebuilt from its screenshot | 19 to 24 s. The two we opened pass the button checks |
| Sharing the card | Qwen4 writing code with nothing lent, and with 5.7 GB lent | 98.6 and 68.8 |
| Sharing the card | Lending 6.5 GB, and taking it back | 0.06 to 3.2 s, and 0.5 s |
| Sharing the card | One Z-Image Turbo picture with Qwen4 loaded | 30 s, 10 of them starting the picture server |
| Qwen4 tests Z-Image Turbo | 24 pictures of its own choosing, looked at and scored | About 19 minutes. Its overall score: 7.4 out of 10 |
| The film | Qwen4-35B-A3B | 52.5 s, 48 pictures, about 37 minutes of work |
| The film | Sonnet 5.5, the same prompts and tools | 50.0 s, 102 pictures, 18:16:24 to 18:54:12 |

This folder holds what was run and what came back: the scripts, every figure they recorded, the servers' own logs,
the prompts, the skills the film job was given, and what both models wrote. There are no model weights here, and no
pictures, films or recordings. The films and the 24 pictures are on the results page: https://claude.ai/artifact/RT2vP7XVB44CdCsTwREmrp.

## What it ran on

The same box as [episode 6](../ep06-qwen4-three-times-faster/README.md#what-it-ran-on): an RTX 3060 with 12 GB in the
16-lane slot, an Intel i9-9900X with 10 cores, and Qwen4-35B-A3B in Unsloth's UD-Q4_K_XL build
([huggingface.co/unsloth/Qwen4-35B-A3B-GGUF](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF)).

| | |
|---|---|
| Strata | 0.2.28, its Qwen4 engine 0.1.75.1: [huggingface.co/strata-engine/Qwen4-35B-A3B-Strata](https://huggingface.co/strata-engine/Qwen4-35B-A3B-Strata) |
| llama.cpp | b13024 |
| Ollama | 0.40.14 (installed) and 0.40.21: [github.com/ollama/ollama/releases/tag/v0.40.21](https://github.com/ollama/ollama/releases/tag/v0.40.21) |
| Picture reader | `mmproj-F16.gguf` from Unsloth's page, beside the model's files |
| Picture model | Z-Image Turbo, int8, in ComfyUI, started by Patchbay (our own app) |
| Agents | Qwen Code 0.29.4 and 0.29.5, on a second computer; Claude Code 2.1.314 for Sonnet 5.5 |
| Measured | 7 December 2026, one run of each unless a row says otherwise |

## Part 1: the draft layer

Qwen4 comes with a small extra layer that guesses the next few tokens. The full model then only checks the guesses.
On a card with 12 GB or less, Strata leaves it off unless asked. So episode 6's 74 tokens a second was Strata
without it. One flag turns it on:

```bash
strata launch --model-path <folder with the two GGUF files> --family qwen4-35b-a3b --model ud-q4_k_xl \
  --data-dir <data folder> --context 32k --vision off --thinking off --tune skip --mtp on \
  --listen 127.0.0.1 --port 8001
```

| Label | Extra flags | Reading 17K (t/s) | Writing, story (t/s) | Writing, code (t/s) | Drafts accepted (story, code) | Expert slots on the card |
|---|---|---|---|---|---|---|
| base32k | none | 1,918 | 73.0 | 74.1 | 6 of 26, 54 of 94 | 3,613 |
| mtp-on | `--mtp on` | 1,910 | 84.0 | 95.7 | 202 of 295, 225 of 276 | 3,141 |

- The first start with `--mtp on` took 117 s while Strata prepared the layer's files. Later starts took 24 to 45 s.
- At 128K with pictures on, writing after a 91,437-token prompt went from 69.2 to 87.7 tokens a second.
- Smaller conversation memory (`--kv k8v4`, `--kv q4_0`) frees room for a few more experts and reads 9 to 13% slower.
  `--set prefill=8192` reads the 4K prompt 11% faster. Every row, the thinking effort test and the 128K runs are in
  [`run-1-engines/README.md`](run-1-engines/README.md).

## Part 2: Ollama

The same GGUF files imported into Ollama, nothing downloaded (`run-1-engines/import.sh`, both parts named, one `FROM`
line each). Ollama 0.40.14 could not load it: "unknown pre-tokenizer type: 'qwen4'". Version 0.40.21 can.

| Label | Setting | Reading 17K (t/s) | Writing, story (t/s) | Writing, code (t/s) | Card memory (GB) | Ollama's own split |
|---|---|---|---|---|---|---|
| v21-default | Ollama 0.40.21 as it starts | refused | 36.2 | 36.1 | 10.6 | 51% processor, 49% card, context 4,096 |
| v21-ctx32k | `OLLAMA_CONTEXT_LENGTH=32768` | 319 | 31.8 | 31.6 | 10.5 | 53% / 47%, context 32,768 |
| v21-ctx32k-b4096 | 32K context and `num_batch` 4096 on every request | 1,029 | 34.1 | 33.9 | 10.9 | 53% / 47%, context 32,768 |

As it starts, Ollama picks a 4,096-token context for an 11.6 GiB card and answers a longer prompt with an error:
"request (4140 tokens) exceeds the available context size (4096 tokens)". Its log shows the two differences from
Strata: about half the model on the card, the rest on the processor, and no draft layer.

## Part 3: the same job on three engines

Qwen Code, an empty folder, and one request: build a calculator as one HTML file
([`run-1-engines/calculator-prompt.txt`](run-1-engines/calculator-prompt.txt)). Each engine at its best setting for a
64K context, thinking on (`run-1-engines/agent-engine.sh`).

| Engine | Wall time | Requests | Tokens written | Writing (t/s) | Energy (card, processor) | Wh per 1,000 tokens | Hand checks |
|---|---|---|---|---|---|---|---|
| llama.cpp b13024, run 1 | 2 min 12 s | 6 | 4,556 | 40.2 | 5.28 Wh (2.41, 2.87) | 1.16 | 7 of 7 |
| Ollama 0.40.21 | 11 min 45 s | 35 | 21,524 | 34.2 | 30.09 Wh (15.95, 14.14) | 1.40 | 7 of 7 |
| Strata 0.2.28, draft layer | 2 min 19 s | 4 | 11,171 | 91.5 | 8.59 Wh (5.55, 3.04) | 0.77 | 7 of 7 |
| llama.cpp b13024, run 2 | 8 min 12 s | 8 | 16,642 | 35.5 | 19.54 Wh (8.18, 11.35) | 1.17 | 7 of 7 |

- All four calculators pass the seven hand checks. They are in [`run-1-engines/calculators/`](run-1-engines/calculators/).
- The same engine with the same settings wrote 4,556 tokens in one run and 16,642 in the next. Sampling is at
  temperature 1.0, and 12,023 of run 2's tokens were thinking before its first file. One run per engine cannot rank
  the engines by wall time. Writing speed and energy per token can be compared.
- Strata drew about 144 W on the card against 60 to 81 W on the others, and finished each token in under half the
  time.

## Part 4: pictures in

In Strata, pictures are one flag, `--vision on`. With the model's own GGUF files, Strata puts the picture reader on
the processor at up to 300 tokens a picture, and takes nothing from the card.

| Label | Reader | Right of 6 | Seconds per picture | Writing, story / code (t/s) | Reading 17K (t/s) | Card memory (GB) |
|---|---|---|---|---|---|---|
| vision-on | processor, 300 (as launched) | 5 | 2.4 to 2.8 (first 4.4) | 84.0 / 96.5 | 1,901 | 11.3 |
| vision-cpu-1024 | processor, 1,024 | 5 | 6.9 to 9.0 | not run | not run | 11.3 |
| vision-gpu | card, 1,024 | 5 | 2.1 to 2.7 (first 4.3) | 83.9 / 94.7 before the first picture, 79.3 / 93.9 after | 1,911 before | 11.4 |

- The questions are in [`run-1-engines/vision-strata.py`](run-1-engines/vision-strata.py): a chart, a viewer's
  comment, a frame of a game, a thumbnail, a calculator and code with line numbers. It got the first five right every
  time. On the code it said line 131 where the answer is 331.
- Given the calculator's screenshot and "Recreate this calculator as one HTML file", it wrote 2,118 to 2,456 tokens
  in 19 to 24 s. The two we opened look like the screenshot and pass the button checks. All four are in
  [`run-1-engines/rebuilt-from-screenshot/`](run-1-engines/rebuilt-from-screenshot/).

## Part 5: a picture model on the same card

Qwen4 fills 11.3 GB of the card. Strata can lend some back and take it later (`--vram-elastic` in its engine, and
one request each way). Patchbay, our own app, asks Strata for 6.5 GB before it starts the picture model and gives it
back after a minute with nothing to draw. Commands and details: [`run-2-shared-card/README.md`](run-2-shared-card/README.md).

| Lent | Slots | Card (MiB) | Story (t/s) | Code (t/s) | Reading 4K / 17K (t/s) |
|---|---|---|---|---|---|
| none | 3,151 | 11,338 | 83.3 | 98.6 | 1,573 / 1,772 |
| 3 GB | 1,799 | 8,646 | 80.0 | 86.7 | not measured |
| 5.7 GB | 514 | 6,086 | 68.9 | 68.8 | not measured |

Reading speed with memory lent was not measured: in those rows all but 5 tokens of each prompt came from Strata's
conversation cache. Run 2's README says more.

Then Qwen4 got a picture model to call whenever it liked, and one job: make 24 test pictures of its own choosing, look
at every one, score each out of 10, and make a showcase page. It took about 19 minutes. Its overall score for
Z-Image Turbo was 7.4. Its prompt, skill, report and showcase page are in
[`run-2-shared-card/picture-test/`](run-2-shared-card/picture-test/).

## Part 6: the film

Both models got the script for a 50-second anime short, two prompts, and five skills: the picture model, two voice
models, a transcriber and ffmpeg. No video model and no music model.

| | Qwen4-35B-A3B (Qwen Code, Strata on the 3060) | Sonnet 5.5 (Claude Code) |
|---|---|---|
| Film | 17:09:20 to 17:57:53 (about 37 min of work, plus a 3.5 min wait on a question it invented and 8 min for an error and `/compress`) | 18:16:24 to 18:54:12 |
| Length | 52.5 s, 1920x1080 | 50.0 s, 1920x1080, 2.39:1 letterbox |
| Pictures | 48 takes, 23 cuts | 102 takes, 21 cuts |
| Motion | ffmpeg zooms over stills | its own Python frame renderer |
| Voices | 6 lines | 9 lines from about 20 auditions |
| Sound | ffmpeg sine tones and noise | its own numpy synthesis |
| Whisper on the whole film | 5 of 6 lines | 9 of 9 |
| Its last message | "verified, shipped" | "I could not hear it", then a list of its weak spots |

The prompts, the five skills as each model got them, both anime scripts, both making-of notes, the code each one
wrote, and a moment-by-moment account of each run are in [`run-3-film/`](run-3-film/). Watch both films and make up
your own mind.

## What is in each folder

| Folder | What it is |
|---|---|
| [`run-1-engines/`](run-1-engines/) | Parts 1 to 4: the Strata, Ollama and picture tests, the calculator job's engine script, every record and server log, and the calculators the model wrote |
| [`run-2-shared-card/`](run-2-shared-card/) | Part 5: lending card memory, and Qwen4's test of Z-Image Turbo with its report |
| [`run-3-film/`](run-3-film/) | Part 6: the film job for both models |
| [`skill/`](skill/) | A skill that walks a coding agent through parts 1, 4 and 5 on your own box |

In the logs and records the box's network address is written `<your-box>` and the home folder `<home>`. Each
folder's README lists its other placeholders.

## Run it again

1. Start from episode 6: the model's files and Strata are set up as its README says.
2. Add `--mtp on` to your Strata launch and measure with `run-1-engines/quick-strata.py`:

   ```bash
   python3 quick-strata.py http://127.0.0.1:8001 my-label my-long-text.txt
   ```

3. Add `--vision on` for pictures. Strata uses a picture reader file beside your model's files if there is one.
   If not, its plan (`strata launch --plan`) says it will download about 0.9 GB.
4. To share the card, turn on `--vram-elastic` and lend memory with `POST /v1/vram` (run 2's README has both).

One caution: we started Strata with `--no-api-key`, on a private network address only. Strata warns that without a
key anyone who can reach the port can use the model and its file tools. Leave that flag out unless the port is closed
to everyone else.

## Hand it to your coding agent

Copy [`skill/run-qwen4-faster-with-pictures-on-12gb/`](skill/run-qwen4-faster-with-pictures-on-12gb/) into your
agent's skills folder, or give your agent a goal, for example:

> Read `ep07-qwen4-95-and-pictures/README.md` in the Weights & Watts repository and the skill in `skill/`. Measure my
> Strata speed as it is, turn on the draft layer and pictures one at a time, then try lending card memory and taking
> it back. Show my numbers beside the ones in the README. Stop and ask before anything that downloads more than 1 GB.

## Still open

- More runs of the calculator job on each engine, or a fixed seed, so wall times can be compared.
- The picture questions on llama.cpp and Ollama with the same reader file.
- Strata's reading speed on a long prompt read from nothing while memory is lent.

## More

- The results page, with the calculators running in your browser, the 24 pictures and both films: https://claude.ai/artifact/RT2vP7XVB44CdCsTwREmrp.
