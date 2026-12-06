# Run 3: the four jobs on Strata

6 December 2026, 13:40 to 14:27. Strata 0.2.28 at 128K context, thinking on, effort high (the launch command is in [`../run-2-strata/README.md`](../run-2-strata/README.md)). Same prompts as episode 5.

The three agent jobs:

```bash
MODEL=qwen4-35b-a3b-ud-q4_k_xl ./run-qwen.sh calculator   # or puzzle, golf
```

Wall time is the last log write minus the job's `.start` file. The solar system was one prompt in a chat app (the prompt is in [episode 5's folder](../../ep05-qwen4-35b-a3b/run-4-direct-chat/)).

| Job | llama.cpp (episode 5) | Strata | Faster | Requests | Tokens written | Last prompt | Energy on Strata | Code | Result |
|---|---|---|---|---|---|---|---|---|---|
| Solar system | 75.3 s | 25.2 s | 3.0× | 1 | 1,560 answer, 78 thinking | 93 | not logged | 1 file, 172 lines | Glowing sun, 3 planets, a moon, stars, drag to orbit. 72.5 tokens a second |
| Calculator | 9 min 39 s | 3 min 47 s | 2.5× | 8 | 17,208 | 31,157 | card 9.25 Wh (152 W average); the processor's counter was not readable then | 301 lines | Passes all 7 hand checks. The opening 13,432-token prompt was read in 7.6 s |
| Sliding puzzle | 19 min 56 s | 2 min 21 s (try 3) | 8.5× | 4 | 9,137 | 22,765 | 8.6 Wh (card 5.5, processor 3.0) | 4 files, 460 lines | `node test.js`: 10 of 10 pass, plays correctly. It opens on the solved board; press Shuffle first |
| Mini golf | 60 min 42 s | 18 min 54 s | 3.2× | 40 | 77,929 | 105,097 | 71.4 Wh (card 46.2, processor 25.2) against 137.0 Wh | 1,574 lines (ts, tsx, css, mjs) | Three holes: The Warm-Up (par 2), Ramp Run (par 3, water and a ramp), Windmill Way (par 3). Scorecard and Next hole work, no console errors |

## Read with the table

- Episode 5's puzzle time includes about 6.5 minutes queued behind Qwen Code's background requests, which were switched off before these runs.
- Golf on Strata averaged 147 W on the card against 65 W on llama.cpp. The card does the work the processor did before and the run takes a third of the time, so the energy about halves.
- The golf conversation reached 105,097 tokens of the 128K limit (87,950 on llama.cpp).

## The two failed puzzle tries

On tries 1 and 2 the model thought for 16,070 and 16,273 tokens, then emitted its stop token inside its thinking. No answer and no tool calls came back, and the folder stayed empty. There is no 16K limit involved: Strata's thinking budget was 24,576 of 32,768. Their logs are `logs/*-puzzle-try1*` and `logs/*-puzzle-try2*`. After `reasoning_close_retry` was switched on, try 3 thought for 7,873 tokens and finished without the retry firing.

## The finished apps, played by hand afterwards

| App | What was checked |
|---|---|
| Solar system | Drag, tilt, zoom |
| Calculator | 12+7=19, 9×8−2=70, 0.1+0.2=0.3, 7÷0=Error, 200×15%=30, backspace 123 to 12, keyboard 45/9=5. All pass. One quirk: after clicking a button, Enter presses that button again; clicking the page first fixes it |
| Puzzle | `node test.js`: 10 passed, 0 failed. Then Shuffle, and solved in 40 moves |
| Golf | One stroke on each hole with a straight shot, final scorecard 3 on par 8, then Play again |

## Files

`prompts/` has each prompt, `work/` every file the model wrote (golf without `node_modules`), `logs/` Qwen Code's event log (`.jsonl`) and every API request (`-api/`) for each job. `summarise.py logs/<job>-api` totals the requests and tokens.
