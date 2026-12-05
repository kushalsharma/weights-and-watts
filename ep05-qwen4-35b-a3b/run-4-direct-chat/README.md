# Run 04: episode 4's real tasks, same wording (4 Dec 2026)

Mume (local build, `mume-local-models` preview) on the Mac, talking to llama-server on the i9: `serve-mume.sh`, Unsloth's settings plus `--cpu-moe`, 32K context, Qwen's thinking-mode sampling (temp 1.0, top_p 0.95, top_k 20), thinking on at the default effort (high). Each task is one prompt in a new chat. Recorded with OBS: `~/Movies/WeightsWatts/qwen4-35b-a3b/2026-12-04_17-13-38.mkv` (8 min 44 s, 3024 × 1964), which has both runs, the Mume fix landing, and both pages tested by hand.

| | Calculator | Solar system |
|---|---|---|
| Whole turn | 99.8 s | 75.3 s |
| First token | 3.6 s | 3.2 s |
| Thinking | 189 tokens | 48 tokens |
| Answer | 2,244 tokens | 1,782 tokens |
| Writing speed | 25.3 t/s | 25.3 t/s |
| KV cache read / written | 0 / 2,524 | 13 / 1,910 |
| Episode 4 (DeepSeek, same prompt) | 11 min thinking off; thinking on stopped at 47 min with no answer | 9.5 min thinking off; 48 min with thinking low |

## Calculator (`calculator-thinking-high/`)

Tested by hand in the browser pane:

| Check | Result |
|---|---|
| Digits, decimal point, + − × ÷, %, clear, backspace present | Yes |
| Mouse: 2 + 3 = 5, then × 4 = 20 | Yes |
| Keyboard: 9 / 0 Enter shows "Error" | Yes |
| 0.1 + 0.2 shows 0.3 (no float noise) | Yes |
| Backspace: 1234 becomes 123 | Yes |
| 200 × 15 % gives 30 | Yes |
| Escape clears | Yes |

It sent the page with no code fence around it. Mume showed it as run-on text; fixed during the run (see below).

## Solar system (`solar-thinking-high/`)

| Check | Result |
|---|---|
| Loads with no errors | Yes. three.js 0.160.0 from jsDelivr via an import map |
| Glowing sun | Yes (sprite glow) |
| Three planets, different sizes, colours, speeds | Yes: radius 1.0 / 1.8 / 1.4, speeds 1.6 / 1.0 / 0.6 |
| Moon around one planet | Yes (the green one) |
| Starfield | Yes |
| Drag moves the camera | Yes (OrbitControls) |
| Weak spot | The planets are nearly black: a point light of 2.5 with three.js 0.160's physical fall-off barely reaches orbits of 12 to 34 units |

Files: the page, `reply.md` (the reply as text), and the chat as saved on the box (`*.messages.json`, `*.meta.json`). Serve with the `qwen4-files` preview (port 8125).

## Mume fixes made during this run (branch `local-models-llama-server-stats` in mume-web, not committed)

- Context showed 8,192: llama-server's model list has no context length, so Mume now reads it from `/props` (shows 32,768).
- KV cache rows were empty: Mume now reads llama-server's `timings.cache_n` (or OpenAI's `cached_tokens`).
- Thinking off did nothing on llama-server: Mume now also sends `chat_template_kwargs.enable_thinking`.
- A reply that is a bare HTML page (no fence) now shows as an html code block. #474's fix covered fenced replies only.
