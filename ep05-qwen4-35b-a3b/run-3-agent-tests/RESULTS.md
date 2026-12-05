# Agent tests: results (4 Dec 2026)

All runs in Qwen Code 0.29.4 on the Mac, talking to llama.cpp b12977 on the i9 (RTX 3060 12 GB). Numbers come from three places: the llama-server logs (`logs/server/`, exact prompt and writing times per request), Qwen Code's API logs (`logs/*-api/`), and the power logger (`logs/*.csv`, card watts from nvidia-smi and processor energy from RAPL, once a second). `numbers.json` holds every figure below plus each request's place in the recordings.

## Servers

| | Qwen4-35B-A3B | Qwen3.8-27B (Huihui abliterated, UD-Q2_K_XL) |
|---|---|---|
| Script | `../run-1-setup/serve-agent.sh`, `--n-cpu-moe 32` (experts of 8 layers on the card) | `../run-1-setup/serve-27b.sh`, all layers on the card |
| Context | 128K (10 layers of experts did not fit at 128K) | 48K (64K did not fit) |
| On the card | 10.9 GB | 11.4 GB |
| Prompt reading | 105 to 115 t/s | 470 to 530 t/s |
| Writing | 24.1 to 24.6 t/s (golf 27.4) | 19.2 t/s |
| Average power while working | card 65 W + processor 73 W = 138 W | card 185 W + processor 43 W = 228 W |

The two models load the machine in opposite ways. Qwen4 keeps most experts in system RAM, so the processor does half the work and the card idles at 65 W. The 27B is dense and sits entirely on the card, which runs near its 170 W limit the whole time.

## Qwen4-35B-A3B

| Test | Wall time | Requests | Output tokens | Prompt read (s) | Writing (s) | First reply after | Energy | Code | Result |
|---|---|---|---|---|---|---|---|---|---|
| Calculator | 9 min 39 s | 10 | 9,639 | 18,822 (179) | 392 | 4 min 2 s | ~22 Wh (est.) | 349 lines | All hand checks pass. Wrote its own test harness and fixed 2 real bugs it found |
| Paper boat game | 19 min 37 s | 6 | 24,652 | 14,855 (137) | 1,024 | 7 min 17 s | ~45 Wh (est.) | 481 lines | Start screen, play, rocks, lanterns, capsize, best score saved, space to replay. Tested itself over ~1,000 simulated frames |
| Sliding puzzle (4 files) | 19 min 56 s, of which ~6.5 min queued behind the game's background requests | 4 | 15,946 | 13,917 (126) | 656 | 16 min 45 s | ~30 Wh (est.) | 490 lines | `node test.js` passes; checked against a brute-force search of all 181,440 3×3 boards. Nit: "1 moves" |
| Bug fix | 3 min 37 s | 6 | 1,433 | 16,315 (148) | 58 | 2 min 16 s | ~8 Wh (est.) | 1 line | Exact fix (`range(count + 1)`), tests untouched, explained the knock-on failure |
| Mini golf (Next.js, 3D) | 60 min 42 s | 34 | 74,253 | 46,394 (436) | 2,707 | 2 min 2 s | **137.0 Wh** (card 62.8, processor 74.2) | 1,495 lines in 13 files | 3 holes: The Warm-Up (par 2), Over the Ramp (par 3), Windmill Way (par 3, turning windmill). Scorecard and result screens. On camera: hole 1 in 3 (Bogey), hole 2 plays |

Estimated energy uses golf's measured 138 W average times the time the server was working; only golf was logged.

## Qwen3.8-27B on the same calculator prompt

| | Qwen4-35B-A3B | Qwen3.8-27B |
|---|---|---|
| Wall time | 9 min 39 s | 18 min 2 s |
| Requests | 10 | 11 |
| Output tokens (mostly thinking) | 9,639 | 19,946 |
| Time reading prompts | 179 s | 32 s |
| Time writing | 392 s | 1,041 s |
| First reply after | 4 min 2 s | 9 min 37 s |
| Energy | ~22 Wh (est.) | **66.2 Wh** (card 53.3, processor 13.0) |
| Wh per 1,000 output tokens | 1.85 (golf, measured) | 3.32 |
| Code | 349 lines | 360 lines |
| Hand check (6 cases) | 6 of 6 | 5 of 6: 200 × 15% shows 6000 (should be 30). Its own 21 tests did not cover it |

The 27B reads a 13,500-token opening prompt in 25 s where Qwen4 takes about 2 minutes, so it wins every step that is mostly reading. It loses overall because it thinks twice as long and writes 20% slower.

## Where the time goes

- **Writing is the bill.** In every run 65 to 96% of the server's time is writing, and most of what is written is thinking. The game's 24,652 tokens at 24 t/s are 17 minutes.
- **Every new session costs ~2 minutes before a word appears** on Qwen4: Qwen Code's opening prompt is about 13,400 tokens, read at ~115 t/s. After that the cache works (85 to 91% of prompt tokens).
- **Tools are cheap.** The server is busy 86 to 99% of each run's wall time. Golf has the most idle time (8 minutes) because of `npm install` and `next build`.
- **Golf's context grew to 87,950 tokens**, which is why the agent server needed 128K.
- **Qwen Code's background requests.** After each answer it sends two extra requests: a "suggest what the user types next" request and a "save memory" request. On a one-slot server with DeltaNet layers each one forces a full re-read of the conversation (14,000 to 15,000 tokens, 2 to 3 minutes on Qwen4). They held the puzzle run up by about 6.5 minutes. Suggestions are now off (`ui.enableFollowupSuggestions: false`); the memory step still runs after a task ends and is excluded from all numbers here. It was also the "unknown" request after the 27B calculator (20:03 to 20:05).

## Recordings

| File | Covers |
|---|---|
| `~/Movies/WeightsWatts/qwen4-35b-a3b/2026-12-04_17-30-58.mkv` (58 min 46 s) | Calculator 0:00 to 9:40, game 10:01 to 29:38, puzzle 29:45 to 49:41, bug fix 49:53 to 53:29, plus the hand tests and play |
| `~/Movies/WeightsWatts/qwen4-35b-a3b/2026-12-04_18-38-06.mkv` (~87 min) | Golf 0:03 to 1:00:44, 27B calculator 1:07:31 to 1:25:32 |

The cut list of clips is in `../05-footage/CLIPS.md`.
