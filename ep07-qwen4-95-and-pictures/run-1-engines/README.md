# Run 1: Strata's draft layer, Ollama, the calculator on three engines, and pictures in

Measured on 7 December 2026. One card (RTX 3060 12 GB in the 16-lane slot), one model file (Qwen4-35B-A3B
UD-Q4_K_XL, the two-part GGUF), the same four prompts as episode 6 (story, code, and about 4K and 17K tokens of our
own notes). One run of each unless a row says otherwise.

In this folder the box's network address is written `<your-box>` and the home folder `<home>`. Nothing else in the
scripts, records or logs was changed, except that the model's summaries of our private notes (the 4K, 17K and 91K
prompts) are left out of the records.

## Where it started (episode 6)

| Engine | Setting | Reading 17K (t/s) | Writing (t/s) | Card memory (GB) |
|---|---|---|---|---|
| llama.cpp b13024 | default batch, every expert on the processor (`--cpu-moe`) | 224 | 31.3 | 5.4 |
| llama.cpp b13024 | best (4096 batch, `--n-cpu-moe 33`, MTP 1) | 932 | 38.1 story, 44.8 code | 11.3 |
| ik_llama.cpp d6960b3 | 4096 batch, experts on the processor | 950 | 28.8 | 8.5 |
| Strata 0.2.28 | `--vision off --thinking off --tune skip`, 32K | 1,831 | 74.5 story, 73.5 code | 11.3 |

## Strata by hand

Scripts:

- `strata-test.sh <label> [extra launch flags]`: `strata launch` at 32K with episode 6's flags (`--vision off
  --thinking off --tune skip`) plus the flags given, then `quick-strata.py`, power logged once a second, then
  `strata launch --stop`. `THINKING=on PROMPTS=think` runs the thinking prompts instead.
- `quick-strata.py <base url> <label> <long text file>`: the four prompts, thinking off, temperature 0, with Strata's
  own counters kept (drafts offered and accepted, tokens taken from its conversation cache).
- `energy.py <power log name> ...`: seconds, card and processor energy of a power log. The power logger is episode
  5's `powerlog.sh` (`ep05-qwen4-35b-a3b/run-3-agent-tests/powerlog.sh`).

The launch line inside `strata-test.sh`:

```bash
strata launch --model-path <folder with the two GGUF files> --family qwen4-35b-a3b --model ud-q4_k_xl \
  --data-dir <data folder> --context 32k --vision off --thinking off --tune skip \
  --listen <your-box> --port 8001 --no-api-key --no-tui --restart --yes <extra flags>
```

| When | Label | Extra flags | Reading 17K (t/s) | Reading 4K (t/s) | Writing, story (t/s) | Writing, code (t/s) | Drafts accepted (story, code) | Card memory (GB) | Expert slots on the card |
|---|---|---|---|---|---|---|---|---|---|
| 05:19 | base32k | none | 1,918 | 1,682 | 73.0 | 74.1 | 6 of 26, 54 of 94 | 11.3 | 3,613 |
| 05:21 | mtp-on | `--mtp on` | 1,910 | 1,667 | 84.0 | 95.7 | 202 of 295, 225 of 276 | 11.3 | 3,141 |
| 05:23 | mtp-off | `--mtp off` | 1,926 | 1,699 | 73.4 | 73.8 | 6 of 26, 54 of 94 | 11.3 | 3,613 |
| 05:24 | kv-k8v4 | `--kv k8v4` (draft layer loaded) | 1,655 | 1,506 | 83.8 | 95.0 | 191 of 276, 230 of 292 | 11.3 | 3,179 |
| 05:26 | base32k-again | none | 1,908 | 1,672 | 84.1 | 94.6 | 202 of 295, 225 of 276 | 11.3 | 3,141 |
| 05:27 | kv-q4_0 | `--kv q4_0 --mtp on` | 1,729 | 1,551 | 85.8 | 93.1 | 206 of 298, 216 of 269 | 11.3 | 3,223 |
| 05:28 | prefill8192 | `--set prefill=8192 --mtp on` | 1,960 | 1,849 | 84.2 | 94.6 | 202 of 295, 225 of 276 | 11.3 | 3,141 |

- **Draft layer (`--mtp on`).** Writing goes from 73.0 to 84.0 t/s on the story (15% more) and from 74.1 to 95.7 on
  code (29% more). After the 4K and 17K prompts it wrote at 90.6 and 92.5 t/s (71.1 and 75.2 without). Reading is
  unchanged. The layer takes 931 MiB of the card, so 3,141 expert slots fit in place of 3,613 (472 fewer). The card
  total stays at 11.3 GB because Strata fills what is free either way. The first start took 117 s, since it prepared
  the layer's files. Later starts took 24 to 45 s.
- **What a plain launch does changed during the test.** At 05:19 a launch with no `--mtp` flag started without the
  layer. Strata's help text says it is off "on a card of 12 GB or less". After the `--mtp on` run had prepared the
  files, the same plain launch at 05:26 loaded it and matched `--mtp on`. So episode 6's 74.5 t/s was Strata without
  its draft layer.
- **Without the layer** Strata still drafts from the text so far ("suffix drafts", windows up to 2 tokens): 6 of 26
  accepted on the story, 54 of 94 on code.
- **Memory format.** `k8v4` and `q4_0` free room for 38 and 82 more expert slots and read the 17K prompt 13% and 9%
  slower than int8 (1,655 and 1,729 against 1,910). Writing is the same within 2 t/s. At 32K there is nothing to
  gain. A longer context is where the smaller memory would count, and that was not tested here.
- **Prefill 8192.** The 4K prompt is read 11% faster (1,849 against 1,667 t/s), the 17K prompt 3% faster (1,960
  against 1,910). Writing unchanged.
- **Same text?** With the draft layer the story came out at 552 tokens, without it 581. `k8v4` gave 526 and `q4_0`
  538. Temperature was 0 in every run, so the settings change the text slightly.
- No tokens came from the conversation cache in any test (`cache_n` 0), so every prompt was read in full.
- Energy over each four-prompt test (card, processor): base32k 1.21 and 0.56 Wh in 29 s; mtp-on 1.09 and 0.49 Wh
  in 26 s; mtp-off 1.19 and 0.56 Wh in 29 s; kv-k8v4 1.11 and 0.49 Wh in 27 s; base32k-again 1.09 and 0.49 Wh in
  26 s; kv-q4_0 1.06 and 0.48 Wh in 26 s; prefill8192 1.04 and 0.48 Wh in 25 s. Card peak 165 to 170 W.

### Thinking effort

`THINKING=on PROMPTS=think strata-test.sh effort-low --effort low`, then `effort-high --effort high`. Draft layer
loaded in both. Three prompts, temperature 0, up to 8,000 tokens.

| Prompt | Effort | Thinking tokens | All tokens | Seconds | Writing (t/s) | Answer |
|---|---|---|---|---|---|---|
| 4,817 times 3,926 | low | 154 | 165 | 1.8 | 109.3 | 18,911,542, correct |
| | high | 311 | 322 | 3.2 | 112.4 | 18,911,542, correct |
| Two jugs, 4 litres | low | 1,306 | 1,631 | 15.6 | 107.2 | 6 steps, correct |
| | high | 1,523 | 1,898 | 18.5 | 104.5 | 6 steps, correct; its aside says the other route takes 7 steps, it takes 8 |
| Longest palindrome in Python | low | 534 | 776 | 8.1 | 101.5 | Passes our 7 cases, O(n²) stated |
| | high | 378 | 738 | 8.0 | 96.9 | Passes our 7 cases, O(n²) stated |

Low effort thought half as long on the sum and 14% less on the jugs, and thought longer than high on the code task.
All six answers were right. On these three prompts low is at most 3 s faster. Three prompts are too few to say more.
Energy (card, processor): low 1.08 and 0.59 Wh in 25 s; high 1.25 and 0.68 Wh in 29 s.

### The draft layer at 128K

The settings we use every day (pictures on, thinking on, effort high), launched three ways with
`CONTEXT=128k DEEP=1 ALSO_THINK=1 VISION=on THINKING=on strata-test.sh <label> --effort high <flags>`. `DEEP=1` adds a
91,437-token prompt of our notes (up to 300 tokens of answer). No prompt was reused from the cache.

| Run | Flags | Expert slots | Card | Story (t/s) | Code (t/s) | Reading 17K (t/s) | Reading 91K (t/s) | Writing after 91K (t/s) |
|---|---|---|---|---|---|---|---|---|
| 128k-mtp-off | `--mtp off` (the everyday setting) | 3,622 | 11.3 GB | 72.3 | 73.6 | 1,813 | 1,716 (53.3 s) | 69.2 |
| 128k-mtp-on | `--mtp on` | 3,150 | 11.3 GB | 82.5 | 96.9 | 1,772 | 1,698 (53.9 s) | 87.7 |
| 128k-mtp-on-q4_0 | `--mtp on --kv q4_0` | 3,194 | 11.3 GB | 81.5 | 94.2 | 1,598 | 1,542 (59.3 s) | 81.5 |

- The draft layer gives the same gain at 128K as at 32K: story +14%, code +32%, and +27% deep in a 91K-token prompt,
  for 472 fewer expert slots and a change in reading speed of 1 to 2%. Drafts accepted: 192 of 287 (story), 234 of
  291 (code), 120 of 140 (after 91K tokens).
- `--kv q4_0` buys back 44 slots and costs about 10% of reading speed, with writing no faster.
- Thinking on (the three thinking prompts, effort high): 82 to 85 t/s without the draft layer, 105 to 110 with it.
  All nine answers right.
- Pictures: 5 of 6 in all three runs, the usual miss on the small line numbers.
- For scale, episode 6's llama.cpp at the same 91K prompt: 604 t/s reading, 29.4 t/s writing after it.

The everyday 128K launch now has pictures and the draft layer on:

```bash
strata launch --model-path <folder with the two GGUF files> --family qwen4-35b-a3b --model ud-q4_k_xl \
  --data-dir <data folder> --context 128k --vision on --mtp on --thinking on --effort high --tune quick \
  --listen <your-box> --port 8001 --no-api-key --no-tui --restart --yes
```

Strata then runs its engine with `--mtp <mtp-rt> --spec 3 --spec-min-p 0.5` in place of `--spec 2`: 3,151 expert
slots, 11.3 GB. After a restart: story 84.5 t/s, code 97.4, reading 17K at 1,768 t/s, and the six picture questions
5 of 6 (`records/quick-strata-128k-everyday-mtp.json`, `records/vision-128k-everyday-mtp.json`).

## Ollama

Scripts:

- `import.sh <part 1> <part 2>`: puts our own GGUF into a separate Ollama store as `qwen4-ud-q4kxl`. Nothing is
  downloaded. Both parts must be named, one `FROM` line each.
- `ollama-test.sh <label> [NAME=VALUE ...]`: starts its own `ollama serve` on 127.0.0.1:11500 with that store, runs
  `quick-ollama.py`, logs power, stops the server. `OLLAMA_DIR=<unpacked release>` picks a release other than the
  installed one.
- `quick-ollama.py`: the four prompts through Ollama's `/api/chat`. Speeds from Ollama's own counters.

| When | What | Result |
|---|---|---|
| 7 Dec 04:56 | Import with only part 1 named | Refused: "split GGUF … has 1 shards, expected 2" |
| 7 Dec 04:59 | Import with both parts named (two `FROM` lines) | Worked in 1 min 53 s. 36 GB, architecture `qwen4exp`, chat template taken from the GGUF, tools and thinking listed |
| 7 Dec 05:01 | `ollama-test.sh default` on Ollama 0.40.14 (what was installed) | Did not load: "unknown pre-tokenizer type: 'qwen4'". Its built-in llama.cpp is older than Qwen4. Log: `server-logs/serve-ollama-default.log` |

Ollama's release notes add Qwen4-35B-A3B in v0.40.21 (4 December). We unpacked
`ollama-linux-amd64.tar.zst` from that release (1,678,084,821 bytes, its sha256 matching GitHub's digest) into a
folder of its own. It loaded the model imported under 0.40.14 without a new import. Token counts match llama.cpp's
(47, 63, 4,140 and 17,211), so the prompts are the same on both.

| When | Label | Setting | Reading 17K (t/s) | Reading 4K (t/s) | Writing, story (t/s) | Writing, code (t/s) | Card memory (GB) | Ollama's own split |
|---|---|---|---|---|---|---|---|---|
| 7 Dec 05:09 | v21-default | Ollama 0.40.21 as it starts | refused | refused | 36.2 | 36.1 | 10.6 | 51% processor, 49% card, context 4,096 |
| 7 Dec 05:12 | v21-ctx32k | `OLLAMA_CONTEXT_LENGTH=32768` | 319 | 313 | 31.8 | 31.6 | 10.5 | 53% / 47%, context 32,768 |
| 7 Dec 05:13 | v21-ctx32k-b4096 | 32K context and `num_batch` 4096 on every request | 1,029 | 1,076 | 34.1 | 33.9 | 10.9 | 53% / 47%, context 32,768 |

The three runs, in the form the scripts take them:

```bash
OLLAMA_DIR=<ollama-0.40.21> ./ollama-test.sh v21-default
OLLAMA_DIR=<ollama-0.40.21> ./ollama-test.sh v21-ctx32k OLLAMA_CONTEXT_LENGTH=32768
OLLAMA_DIR=<ollama-0.40.21> QUICK_OPTIONS='{"num_batch": 4096}' ./ollama-test.sh v21-ctx32k-b4096 OLLAMA_CONTEXT_LENGTH=32768
```

- **As it starts:** Ollama picks a 4,096-token context for an 11.6 GiB card ("vram-based default context") and answers
  a longer prompt with HTTP 400: "request (4140 tokens) exceeds the available context size (4096 tokens)". It starts
  llama.cpp's server with `-b 512 -ub 512 --flash-attn auto` and lets llama.cpp place the experts (about half the
  model on the card).
- **32K context:** the 17K prompt is read in 53.9 s. Writing after the 4K prompt was 14.6 t/s on 150 tokens; after the
  17K prompt (model reloaded first, see `quick-ollama.py`) 33.9.
- **4,096 batch:** the 17K prompt is read in 16.7 s; writing after the long prompts 31.3 and 30.7.
- Energy over each whole test (card, processor): default 0.85 and 0.74 Wh in 45 s; 32K 2.50 and 2.04 Wh in 131 s;
  32K with the 4,096 batch 1.67 and 1.25 Wh in 76 s.

## The calculator agent job

The same job as episodes 5 and 6: Qwen Code on a second computer, a new empty folder, the prompt in
`calculator-prompt.txt`, approval mode yolo (`run-qwen.sh calculator`). One engine at a time on `<your-box>:8001`,
thinking on, 64K context. 32K is too small for this job: Qwen Code asks for up to 32,768 new tokens and the
conversation reached 40,611 tokens on Ollama.

Scripts:

- `agent-engine.sh start <llama|ollama|strata> <label>` and `agent-engine.sh stop <engine>`: one engine in the
  background at its best setting for 64K.
  - llama.cpp b13024: `-c 65536 -ub 4096 -b 4096 --n-cpu-moe 33`, MTP 1 draft, Qwen's thinking-mode sampling, no
    picture reader. `--n-cpu-moe 36` was tried first (9.4 GB on the card, story 31.7 t/s). 33 fits at 11.1 GB and
    writes the story at 33.9 and code at 39.4, and reads 17K at 932 t/s.
  - Ollama 0.40.21: our imported file as `qwen4-agent` (64K context, 4,096 batch, temperature 1.0, top-p 0.95,
    top-k 20), on its OpenAI-style address. 55% processor, 45% card by its own count, 10.9 GB on the card.
  - Strata 0.2.28: `--context 64k --thinking on --effort high --mtp on`, 11.3 GB on the card, 3,199 expert slots.
- `wait-job.sh <event log>`: waits until a run's log and the card have gone quiet.
- `calc-stats.py <log name>`: wall time, requests and tokens of a run from Qwen Code's logs.
- `energy.py <power log> <start> <end>`: energy between a run's start and its last log write.

| When | Engine | Qwen Code | Wall time | Requests | Tokens written | Peak context | Writing (t/s) | Opening prompt read (t/s) | Energy (card, processor) | Wh per 1,000 tokens | Code | Hand checks |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 05:42 | llama.cpp b13024, run 1 | 0.29.4 | 2 min 12 s | 6 | 4,556 | 18,044 | 40.2 | 823 | 5.28 Wh (2.41, 2.87) | 1.16 | 320 lines | 7 of 7 |
| 05:46 | Ollama 0.40.21 | 0.29.5 | 11 min 45 s | 35 | 21,524 | 40,611 | 34.2 | 825 | 30.09 Wh (15.95, 14.14) | 1.40 | 324 lines | 7 of 7 |
| 06:00 | Strata 0.2.28, draft layer | 0.29.5 | 2 min 19 s | 4 | 11,171 | 23,634 | 91.5 | 822 | 8.59 Wh (5.55, 3.04) | 0.77 | 299 lines | 7 of 7 |
| 06:04 | llama.cpp b13024, run 2 | 0.29.5 | 8 min 12 s | 8 | 16,642 | 29,306 | 35.5 | 739 | 19.54 Wh (8.18, 11.35) | 1.17 | 314 lines | 7 of 7 |

- **Wall time follows how much the model writes, and that changes from run to run.** The same engine with the same
  settings wrote 4,556 tokens in one run and 16,642 in the next. Sampling is at temperature 1.0, and most of the
  tokens are thinking: 12,023 of run 2's tokens came before its first file. Ollama's run went on to test and fix its
  own code over 35 requests. One run per engine cannot rank the engines by wall time.
- **Per token.** Strata wrote at 91.5 t/s over its whole run, llama.cpp at 40.2 and 35.5, Ollama at 34.2. Per 1,000
  tokens written a run took 12.4 s on Strata, 29.0 and 29.6 s on llama.cpp and 32.8 s on Ollama.
- **Energy per 1,000 tokens:** Strata 0.77 Wh, llama.cpp 1.16 and 1.17, Ollama 1.40. Strata draws about 144 W on the
  card against 60 to 81 W on the others (card Wh over wall time), and finishes each token in under half the time.
- **Reading the 12,650 to 13,401-token opening prompt:** about 820 t/s on all three (llama.cpp 823 and 739). On
  Strata it was the first long prompt after the start. A 10,115-token prompt later in the same run read at 1,424 t/s.
- **Drafts accepted:** Strata 6,013 of 7,563 (80%); llama.cpp 2,182 of 2,372 (92%) and 7,554 of 9,084 (83%), one
  draft at a time. Ollama's llama.cpp ran without drafting.
- **Against the earlier runs:** episode 5's llama.cpp run took 9 min 39 s for 9,639 tokens (24.6 t/s, 4 lanes,
  every expert on the processor). Episode 6's Strata run took 3 min 47 s for 17,208 tokens at 128K without the draft
  layer.
- **Qwen Code updated itself** from 0.29.4 to 0.29.5 during llama.cpp's first run, so that run was repeated on
  0.29.5 (run 2).
- **Hand checks** (buttons clicked and keys pressed): 12+7=19, 9×8−2=70, 0.1+0.2=0.3, 7÷0=Error, 200×15%=30,
  backspace 123→12, keyboard 45/9=5. All four calculators pass all seven, and Enter after a mouse click gives "=" in
  all four. Episode 6's Strata calculator pressed the clicked button again.
- The four calculators, as the model wrote them: `calculators/llama-cpp-run-1.html`, `llama-cpp-run-2.html`,
  `ollama.html` and `strata.html`. Server logs: `server-logs/serve-agent-*.log`.

## Strata with pictures on

Strata 0.2.28 at 32K with the draft layer, thinking off, and the picture reader on.

- `VISION=on strata-test.sh <label> --mtp on`: the launch with `--vision on`, the four speed prompts, then the picture
  questions and the rebuild job.
- `vision-strata.py <base url> <label> <folder>`: six pictures, each with a question whose answer we know;
  temperature 0, up to 400 tokens. `BUILD=1` sends the calculator screenshot with "Recreate this calculator as one
  HTML file". The questions and the words a right answer must hold are in the script.
- The six pictures are not here. They are a chart from episode 6, a viewer's comment, a frame of the golf game,
  episode 6's thumbnail, a screenshot of a calculator and a screenshot of code with line numbers. All are 1280 x 720
  except the calculator, 800 x 1126. Any pictures of your own work with the script, with your own questions.
- `rebuilt-from-screenshot/`: the four calculators it rebuilt from the screenshot.

**The reader file.** `strata launch --plan` says "About 0.9 GB to download: the picture reader" (`mmproj-BF16.gguf`,
902,822,144 bytes, from `unsloth/Qwen4-35B-A3B-GGUF`). The launch used the `mmproj-F16.gguf` already beside our model
files and fetched nothing.

**What the launch flags do for your own GGUF files.** The launch always writes the reader as "on the processor, at
most 300 tokens a picture". `--vision gpu` and a remembered limit are not applied: runs `vision-on-b` (limit set to
1,024 in the installed config first) and `vision-on-c` (`--vision gpu`) both started as processor, 300, and are
repeats of `vision-on`. The limit and the device did change when set by hand in the launch's run config
(`vision.max_tokens` and `vision.gpu` in the launch's JSON file) and the saved profile was started with
`strata runtime start --profile launch-ud-q4_k_xl-32k`.

| When | Label | Reader | Tokens per picture | Right of 6 | Seconds per picture | Writing, story / code (t/s) | Reading 17K (t/s) | Card memory (GB) |
|---|---|---|---|---|---|---|---|---|
| 06:23 | vision-on | processor, 300 (as launched) | 316 to 334 with the question | 5 | 2.4 to 2.8 (first 4.4) | 84.0 / 96.5 | 1,901 | 11.3 |
| 06:26 | vision-on-b | the same | the same | 5 | 2.4 to 5.8 | 82.3 / 94.3 | 1,911 | 11.3 |
| 06:28 | vision-on-c | the same | the same | 5 | 2.4 to 3.6 | 84.0 / 94.9 | 1,909 | 11.3 |
| 06:31 | vision-cpu-1024 | processor, 1,024 | 922 to 978 | 5 | 6.9 to 9.0 | not run | not run | 11.3 |
| 06:33 | vision-gpu | card, 1,024 | 922 to 978 | 5 | 2.1 to 2.7 (first 4.3) | 83.9 / 94.7 before the first picture, 79.3 / 93.9 after | 1,911 before | 11.4 |

- **Turning pictures on costs nothing in text speed** with the reader on the processor: 84.0 and 96.5 t/s against
  84.0 and 95.7 with pictures off, the same 3,141 expert slots, the same 11.3 GB.
- **The five it gets right every time:** the chart's three labels and numbers (25, about 38, 74), the comment (44
  tok/s at 64k, a 3080 Ti), the golf frame (The Warm-Up, par 2, 1 stroke, red flag), the thumbnail (135 GB, 12 GB, a
  graphics card with two fans), the calculator (78 ÷ 6, 13, a green equals button).
- **The one it misses: small text.** The code screenshot's `equals();` is on line 331 and the last line is 346. At
  300 tokens it answered 131 and 141. At 1,024 tokens it read the last line as 346 and put `equals();` on 330, one
  line off. A 1280 x 720 picture comes to about 920 tokens at 1,024, so a higher limit would not add detail.
- **Time per picture:** about 1.3 s for the processor reader at 300 tokens, about 6 s at 1,024 tokens, under 1 s on
  the card. The model then reads the picture's tokens in 0.6 s (300) or 1.1 s (1,024).
- **Reader on the card:** it starts with the first picture (1.7 s, 1,168 MiB) and stops after 120 s without one.
  Strata keeps 2,048 MiB of the expert cache free for it.
- **Rebuilding the calculator from its screenshot:** 2,118 to 2,456 tokens at 107 to 113 t/s, 19 to 24 s, 273 to 302
  lines. The `vision-on` and `vision-gpu` results were opened in a browser: both look like the original (dark card,
  purple operator column, green equals, the expression line above the result) and pass the button checks (12+7,
  9×8−2, 0.1+0.2, 7÷0, 200×15%, backspace). `vision-on` also passed keyboard 45/9. The other two were not opened.
- The three default runs gave differently worded answers at temperature 0, so Strata's output is not repeatable
  run to run with these settings.
- Energy over each run (card, processor): vision-on 2.48 and 1.50 Wh in 65 s; vision-on-b 2.45 and 1.50 Wh in
  66 s; vision-on-c 2.46 and 1.50 Wh in 66 s; vision-cpu-1024 (pictures only) 0.77 and 1.46 Wh in 47 s, the
  processor averaging 111 W; vision-gpu 2.64 and 1.44 Wh in 68 s.

## Where the engines stand

| Engine | Setting | Reading 17K (t/s) | Writing, story (t/s) | Writing, code (t/s) |
|---|---|---|---|---|
| Ollama 0.40.14 | as installed | does not load Qwen4 | | |
| Ollama 0.40.21 | as it starts | refused (4,096 context) | 36.2 | 36.1 |
| Ollama 0.40.21 | 32K context, 4,096 batch | 1,029 | 34.1 | 33.9 |
| llama.cpp b13024 | best | 932 | 38.1 | 44.8 |
| ik_llama.cpp | 4,096 batch | 950 | 28.8 | |
| Strata 0.2.28 | 32K, without the draft layer (episode 6) | 1,831 | 74.5 | 73.5 |
| Strata 0.2.28 | 32K, draft layer | 1,910 | 84.0 | 95.7 |
| Strata 0.2.28 | 32K, draft layer, prefill 8192 | 1,960 | 84.2 | 94.6 |
| Strata 0.2.28 | 128K, pictures on, without the draft layer | 1,813 | 72.3 | 73.6 |
| Strata 0.2.28 | 128K, pictures on, draft layer | 1,772 | 82.5 | 96.9 |

## Files

| File | What it is |
|---|---|
| `strata-test.sh`, `quick-strata.py`, `vision-strata.py` | The Strata speed tests and the picture questions |
| `import.sh`, `ollama-test.sh`, `quick-ollama.py` | The Ollama import and speed tests |
| `agent-engine.sh`, `run-qwen.sh`, `calculator-prompt.txt`, `wait-job.sh`, `calc-stats.py` | The calculator job: the engine script, the agent's start script, the prompt and the counting scripts |
| `energy.py` | Energy from a power log |
| `records/` | What each test wrote: `quick-*.json`, `vision-*.json` and the printed `out-strata-*.txt` |
| `server-logs/` | Each server's own log: `launch-strata-*`, `serve-strata-*`, `serve-ollama-*`, `serve-agent-*` |
| `log-lines.md` | The lines from those logs that the episode quotes |
| `calculators/`, `rebuilt-from-screenshot/` | The calculators the model wrote, unchanged |

Not here: Qwen Code's event logs and API requests for the calculator runs (they hold the second computer's folder
names), the six test pictures, and our notes used as the long prompts. `quick-strata.py` and `quick-ollama.py` take
any long text file. Use one of your own of about 64,000 characters.
