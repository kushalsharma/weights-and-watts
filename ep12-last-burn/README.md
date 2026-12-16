# Episode 12: DeepSeek and Qwen4 build the same lunar landing game

Watch the episode: https://youtu.be/QCUEqaY8uJs. Play both games in your browser: https://testedlocally.com/projects/last-burn

DeepSeek V4.1 Flash and Qwen4-35B-A3B got the same prompt on the same RTX 3060 with 12 GB: build LAST BURN, a lunar
landing game in one HTML file. The player makes one decision, the height at which the engine fires. Then each model
got one try at repairing the flight code in its own game.

| Part | What we measured | DeepSeek V4.1 Flash | Qwen4-35B-A3B |
|---|---|---|---|
| The game | Thinking off, 30,000-token limit: time | 57 min 26 s | 2 min 22 s |
| The game | Output and speed | 28,314 tokens, 8.2 a second | 11,778 tokens, 83.9 a second |
| The game | Energy, the graphics card only | 73.5 Wh | 6.3 Wh |
| The game | Does it play? | Yes. At 34 m it lands or crashes depending on frame timing | No. It freezes at launch |
| The game | The build used for the repair | The same one | A later run with thinking on high. At 35 m it hangs above the pad |
| The repair | One try: time | 11 min 42 s, thinking off | 3 min 0 s, thinking on high |
| The repair | Output and speed | 5,301 tokens, 7.9 a second | 13,460 tokens (12,305 of them thinking), 75.4 a second |
| The repair | Energy, the graphics card only | 14.8 Wh | 8.1 Wh |
| The repair | Touchdown at 34 m and 35 m (worked out: 1.79 m/s for both) | 1.79 and 1.79 m/s | 1.95 and 1.72 m/s |
| The repair | Test flights passed, of 7,098 | 7,097 | 4,991 |

This folder holds the prompts, every game as the models wrote it, both repairs, the records and the two test programs.

## What it ran on

| | |
|---|---|
| Card | RTX 3060, 12 GB, in a 16-lane slot |
| Processor and memory | Intel i9-9900X, 10 cores, 53 GB |
| Drives | Two 500 GB NVMe drives |
| DeepSeek | DeepSeek V4.1 Flash 1214 in AtomicChat's uncensored IQ1_M build, 231.5 GB, split across the two drives. Strata 0.2.13, 519 experts on the card, 5 experts a token, drafting off |
| Qwen4 | Qwen4-35B-A3B in AtomicChat's uncensored v6 build, AD-Q4_K_M, 38.6 GB. Strata 0.1.79, drafting on. The lookup table is Unsloth's copy, because Strata can't read the one in this build |
| Both | 32,768 tokens of context, seed 42, temperature 0.6, top_p 0.95, top_k 20, no penalties |
| Measured | 16 December 2026 |

The engines, the drafting and the thinking settings differ, so the times say how long each model took here. They are
not a matched speed test. The same prompt and seed can give a different answer on Strata.

## The game

The prompt is [`prompts/game.txt`](prompts/game.txt). The lander starts 100 m up, falling at 8 m/s. Gravity is
1.6 m/s². While the engine fires, the ship slows by 4 m/s every second. The engine stops at touchdown, or when the ship
stops falling, and can't fire again. 2 m/s or slower at touchdown is a landing.

| Game | Thinking | Time | Output tokens | Tokens a second | Card energy | What happens |
|---|---|---|---|---|---|---|
| [`deepseek-1-cut-off`](games/deepseek-1-cut-off.html) | off | 34 min 4 s | 16,384 | 8.1 | 43.0 Wh | Cut off at a 16,384-token limit, in the middle of a line |
| [`deepseek-2-played`](games/deepseek-2-played.html) | off | 57 min 26 s | 28,314 | 8.2 | 73.5 Wh | Plays. 20 m crashes at 12.67 m/s, 34 m crashes at 2.44, 35 m lands at 1.60 |
| [`qwen4-1-thinking-off`](games/qwen4-1-thinking-off.html) | off | 2 min 22 s | 11,778 | 83.9 | 6.3 Wh | Freezes at launch. One line near the end makes the browser's frame function call itself |
| [`qwen4-2-high`](games/qwen4-2-high.html) | high, 1 token used | 5 min 13 s | 25,589 | 82.1 | 14.1 Wh | The lander starts by going up, and the flight never ends |
| [`qwen4-3-high`](games/qwen4-3-high.html) | high, 1 token used, seed 2 | 5 min 19 s | 26,190 | 82.0 | 14.4 Wh | A black screen. It uses a value before it exists |
| [`qwen4-4-high-played`](games/qwen4-4-high-played.html) | high, 13,804 tokens used | 6 min 27 s | 30,000 | 77.5 | 17.4 Wh | Plays. 34 m lands at 1.88 m/s. At 35 m and 40 m it hangs above the pad |

- DeepSeek's second run reused 990 of its 991 prompt tokens from the first one. Qwen4's first run reused none.
- With thinking on high, Qwen4 often skipped it on this prompt. The two runs marked "1 token used" are that.
- Qwen4's last run finished one whole page, then started it again and reached the limit. The game here is the first
  complete page, unchanged. The whole answer is [`answers/game-qwen4-4.txt`](answers/game-qwen4-4.txt).
- DeepSeek's game checks the height at the start of each small step. The ship can pass the line inside a step, so the
  engine fires a little late, and how late depends on the frame timing.
- Qwen4's game doesn't remember that its one burn is spent. When the ship stops, the engine goes off, the height is
  still below the line, and the engine comes back on.

## The repair

Each model got its own flight code, the rules and the same bug report: 34.0 m can crash inconsistently, and 35.0 m can
leave the lander hanging. It could replace one function. One try each, and nothing corrected by hand. The prompts:
[DeepSeek](prompts/repair-deepseek.txt), [Qwen4](prompts/repair-qwen4.txt). The prompts name 34.0 and 35.0 m. They
don't name 35.2 m.

| Ignition | Worked out | DeepSeek, repaired | Qwen4, repaired |
|---|---|---|---|
| 0 m | 19.60 m/s, crash | 19.60, crash | 19.60, crash |
| 20 m | 12.65 m/s, crash | 12.65, crash | 12.66, crash |
| 33.9 m | 2.08 m/s, crash | 2.08, crash | 2.22, crash |
| 34 m | 1.79 m/s, landed | 1.79, landed | 1.95, landed |
| 34.1 m | 1.44 m/s, landed | 1.44, landed | 1.64, landed |
| 35 m | 1.79 m/s, landed | 1.79, landed | 1.72, landed |
| 35.1 m | 1.91 m/s, landed | 1.91, landed | 1.85, landed |
| 35.2 m | 2.02 m/s, crash | 2.02, crash | 1.96, landed |
| 40 m | 5.06 m/s, crash | 5.06, crash | 5.04, crash |
| 100 m | 17.16 m/s, crash | 17.16, crash | 17.16, crash |

Read off the screen in Chrome at 60 frames a second, with the network blocked. There was one burn at most in every
flight, no hovering and no browser errors.

The prompt asked for one function and nothing else. DeepSeek put its function in a code fence, which was taken off.
Qwen4 sent the same function twice, and both copies are in its repaired game. Everything else in both games is
unchanged.

## Every height

Each flight function was also run on its own, the way its game calls it: every 0.1 m from 0 to 100, 13 heights in
between, and seven frame timings. That is 7,098 flights. A flight passes when it ends, the verdict is right, the
engine fires once at most, and the speed and the time are within 0.01 of the worked-out answer.

| Flight function | Passed | Never ended | Wrong verdict |
|---|---|---|---|
| DeepSeek, original | 160 of 7,098 | 0 | 44 |
| DeepSeek, repaired | 7,097 of 7,098 | 0 | 0 |
| Qwen4, original | 1,365 of 7,098 | 4,648 | 7 |
| Qwen4, repaired | 4,991 of 7,098 | 0 | 28 |
| Qwen4, repaired, one sign changed by hand | 7,098 of 7,098 | 0 | 0 |

- **DeepSeek's one miss:** 0 m at 144 frames a second, 19.586 m/s against 19.596. It is still a crash.
- **Qwen4's misses** are heights from 17.2 to 46.2 m, and most are small errors in speed or time. The verdict is wrong at 33.93,
  33.95, 35.18 and 35.2 m. Only 35.2 can be picked on the slider.
- **The sign:** Qwen4 counts speed downwards and height upwards. Its line is `alt=alt0 - v0*te + 0.5*a*te*te`. The plus should be
  a minus. With it changed in both copies, in a separate test file, every flight passes. That file is ours:
  [`checks/qwen4-sign-changed.js`](checks/qwen4-sign-changed.js). It is not Qwen4's result.

## Try it yourself

Open any file in [`games/`](games/) in a browser. Each one is a single page with nothing to install.

To run the height test you need Node:

```
cd checks
node every-height.mjs qwen4 qwen4-repaired.js ../records/expected.csv out.csv
node every-height.mjs deepseek deepseek-repaired.js ../records/expected.csv out.csv
```

`play.mjs` plays a game in a separate Chrome window you don't see, with real mouse and key presses, and films it. It has the Mac path to
Chrome near the top. Change it for your system.

To give the models the same job, send `prompts/game.txt` as one message with the settings above.

## The models and tools

| | Made by | Where |
|---|---|---|
| DeepSeek V4.1 Flash 1214 | DeepSeek | [deepseek-ai/DeepSeek-V4.1-Flash-1214](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214), in AtomicChat's build: [AtomicChat/DeepSeek-V4.1-Flash-1214-Uncensored-GSQ-RCO-GGUF](https://huggingface.co/AtomicChat/DeepSeek-V4.1-Flash-1214-Uncensored-GSQ-RCO-GGUF) |
| Qwen4-35B-A3B | Qwen | [Qwen/Qwen4-35B-A3B](https://huggingface.co/Qwen/Qwen4-35B-A3B), in AtomicChat's build: [AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF) |
| Strata | Niko1221 | [github.com/Niko1221/Strata](https://github.com/Niko1221/Strata) |

## Files

| Path | What it is |
|---|---|
| [`prompts/`](prompts/) | The game prompt and the two repair prompts, as sent |
| [`games/`](games/) | Six games as written, and the two repaired ones |
| [`answers/`](answers/) | Both repairs as they came, Qwen4's thinking, and its whole last game answer |
| [`records/runs.csv`](records/runs.csv) | One row a run: settings, tokens, times, power, heat, memory, energy |
| [`records/expected.csv`](records/expected.csv) | The worked-out speed, time and verdict for every slider setting |
| [`records/`](records/) | `every-height-*.csv` has one row a flight; the `.txt` beside it is the summary |
| [`checks/`](checks/) | The two test programs, and the flight functions they ran |
