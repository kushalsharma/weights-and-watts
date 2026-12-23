# Claude Opus 5.6 and Sonnet 5.6: first tests

Production `2026-12-22-claude-5-6-first-tests`.

- Watch the film: https://youtu.be/5bTGCJwK1iA
- Watch the live stream: https://youtu.be/cFooc1APJjk

Results page, with each model's finished video and the last picture it checked: https://claude.ai/artifact/CqnmdcnHssdgfwErsTDdgk

Claude Opus 5.6 and Sonnet 5.6 launched on 21 December 2026. The next night both got the same six prompts, live, on the
same machine. Each prompt went to both models at the same time, word for word, in separate locked folders. Extra-high
effort in Claude Code 2.1.354. One prompt each and no follow-up messages.

All six tests are here.

| Test | Prompt | | Sonnet 5.6 | Opus 5.6 |
|---|---|---|---|---|
| 1. Open-world game in three.js | [prompt](prompts/01-open-world-game.txt) | Time | 46 min 22 s | 84 min 24 s |
| | | Tool calls, files written | 213, 48 | 229, 50 |
| | | API list price | $7.59 | $20.50 |
| | | Delivered | Yes, a game it named Starwake | Yes, a game it named The Unlit Sky |
| 2. VFX shot from a C++ renderer | [prompt](prompts/02-vfx-shot-cpp-renderer.txt) | Time | 37 min 33 s | 67 min 34 s |
| | | Tool calls, files written | 135, 16 | 141, 16 |
| | | API list price | $4.20 | $8.12 |
| | | Delivered | Yes, a 12-second shot | Yes, a 12-second shot |
| 3. Animated explainer video | [prompt](prompts/03-animated-explainer.txt) | Time | 32 min 29 s | See the note below |
| | | Tool calls, files written | 250, 10 | 120, 18 |
| | | API list price | $2.56 | $5.41 |
| | | Delivered | Yes, a 60-second film | No. Our test setup closed it before it finished |
| 4. CGI shot in Blender | [prompt](prompts/04-cgi-shot-blender.txt) | Time | 60 min 11 s | 116 min 41 s |
| | | Tool calls, files written | 642, 262 | 147, 29 |
| | | API list price | $4.74 | $7.02 |
| | | Delivered | Yes, a 10-second shot and its Blender file | Yes, a 10-second shot and its Blender file |
| 5. Real-time disaster sandbox | [prompt](prompts/05-disaster-sandbox.txt) | Time | 59 min 21 s | 51 min 52 s |
| | | Tool calls, files written | 255, 43 | 125, 34 |
| | | API list price | $7.30 | $12.41 |
| | | Delivered | Yes, a sandbox it named Ruin Bay | Yes, a sandbox it named Disaster Sandbox |
| 6. Vertical 3D short | [prompt](prompts/06-vertical-3d-short.txt) | Time | 133 min 39 s | 89 min 13 s |
| | | Tool calls, files written | 1,057, 22 | 135, 26 |
| | | API list price | $4.52 | $6.43 |
| | | Delivered | Yes, a 30-second vertical short | Yes, a 30-second vertical short |

- **Time** runs from the moment the prompt was sent to the model's last words.
- **API list price** is what the tokens each run used would cost at Anthropic's list prices. The runs themselves used a
  Claude plan. Every token count is in [`records/runs.csv`](records/runs.csv).
- The models wrote every model, texture, picture and sound in code. The prompts told them to download no assets.

## Read this before you compare the two

These tests ran two at a time on one machine. That caused four problems. All four are ours, not the models'.

1. **The two runs could see each other.** Each run was locked to its own folder, but both shared the machine's local
   ports and its one graphics card. In test 1, Sonnet's server found its port taken, moved to the next one, and its
   test loaded the other model's page once. It noticed and moved on. In test 4, Opus saw another Blender job on the
   card, which was Sonnet's, and waited about 19 minutes for it rather than break the 30-minute render limit.
2. **Test 3 is not a fair result for Opus.** Opus ended its turn at 31 min 51 s with its 3D frames still rendering in
   the background. Our test setup then marked the run done and closed its session at 77 min 45 s. That stopped the
   renders, so Opus never put its film together. Its code is here. Its film is not.
3. **Frame rates and render times were measured on a shared machine.** Each model timed its own work while the other
   model, and the live stream's encoder, were using the same processor and card.
4. **Test 5 was cut once and reopened.** At 49 minutes Sonnet ended a test of its own start script by stopping every
   process with its server's command line. Our test setup's main program had the same command line and a run could
   see every process on the machine, so it stopped too, and both runs ended with it. We reopened each run in its own
   conversation with one message saying our setup had closed its session. Test 5's times count working time only,
   before and after the cut. From then on each run sees only its own processes.

Opus's time on test 4 also includes a first full render that it threw away. All 240 frames came out clean, but
the render took 30 min 32 s and the prompt's limit was 30 minutes. It lowered two quality settings, checked that the
frames looked the same, and rendered again in 23 min 31 s.

## What is in this folder

| Folder | What it holds |
|---|---|
| [`prompts/`](prompts/) | The six prompts, exactly as sent |
| `test-1-open-world-game/` | Each model's game as it left it. `npm start` in a model's folder runs it. Nothing to install |
| `test-2-vfx-shot-cpp-renderer/` | Each model's renderer, its sound code and its build script |
| `test-3-animated-explainer/` | Each model's code for the film |
| `test-4-cgi-shot-blender/` | Each model's Blender scripts and sound code |
| `test-5-disaster-sandbox/` | Each model's sandbox as it left it. Each model's own README says how to start it |
| `test-6-vertical-3d-short/` | Each model's Blender scripts, captions and sound code for the short |
| [`records/`](records/) | One row for each run: time, tool calls, files, tokens and price |

Inside each test, `sonnet-5-6/` and `opus-5-6/` hold what that model wrote. Nothing in them has been edited.

Left out to keep the repository small: rendered frames, build folders, caches, sound files, and the textures Opus's
`texgen.py` makes for test 4. The models' own scripts make all of them again.

## The finished videos and Blender files

They are attached to the release with the same name as this folder:
https://github.com/kushalsharma/weights-and-watts/releases/tag/2026-12-22-claude-5-6-first-tests

| File | Test | Model |
|---|---|---|
| `test-2-vfx-shot-sonnet-5-6.mp4` | 2 | Sonnet 5.6 |
| `test-2-vfx-shot-opus-5-6.mp4` | 2 | Opus 5.6 |
| `test-3-explainer-sonnet-5-6.mp4` | 3 | Sonnet 5.6 |
| `test-4-cgi-shot-sonnet-5-6.mp4`, `test-4-cgi-shot-sonnet-5-6.blend` | 4 | Sonnet 5.6 |
| `test-4-cgi-shot-opus-5-6.mp4`, `test-4-cgi-shot-opus-5-6.blend` | 4 | Opus 5.6 |
| `test-6-vertical-short-sonnet-5-6.mp4` | 6 | Sonnet 5.6 |
| `test-6-vertical-short-opus-5-6.mp4` | 6 | Opus 5.6 |

## What it ran on

| | |
|---|---|
| Processor and memory | Intel i9-9900X, 10 cores, 53 GB |
| Card | RTX 3060, 12 GB |
| System | Linux, with Node, Python, ffmpeg, g++, Blender and Chrome installed |
| Models | `claude-opus-5-6` and `claude-sonnet-5-6` in Claude Code 2.1.354, extra-high effort |
| Each run | Its own folder, locked: the rest of the machine read-only and the home folder hidden |
| Ran | 21 and 22 December 2026, live |
