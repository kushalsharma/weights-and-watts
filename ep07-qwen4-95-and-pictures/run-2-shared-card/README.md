# Run 2: a picture model on the same card

Measured on 7 December 2026, on the same box as run 1 (RTX 3060 12 GB). Qwen4-35B-A3B on
Strata 0.2.28 fills the card: 11.3 GB of 12. The picture model is Z-Image Turbo in an int8 build, run by ComfyUI
through Patchbay, our own app for running models. It needs about 6.5 GB of card memory.

Placeholders: `<your-box>` is the box's network address, `<patchbay>` is Patchbay's folder, `<box>` the box's name in
Patchbay, and `<home>` the home folder.

## Strata gives memory back

Strata's engine has `--vram-elastic`. With it, Strata keeps its expert cache in 512 MiB pieces and can hand card
memory to another program between requests, and take it back later. We added `"vram_elastic": true` to a copy of
the everyday 128K launch file (pictures on, draft layer on, thinking on, effort high) and started that profile:

```bash
strata runtime start --profile launch-ud-q4_k_xl-128k-elastic
```

Lending and taking back are one request each (`POST /v1/vram`):

```bash
# lend: keep 6,656 MiB of the card free for someone else
curl -s -X POST http://<your-box>:8001/v1/vram -H 'content-type: application/json' -d '{"reserve_mib": 6656}'
# take it back
curl -s -X POST http://<your-box>:8001/v1/vram -H 'content-type: application/json' -d '{"reserve_mib": null}'
```

- Lending 6,656 MiB took 0.06 to 3.2 s. The card went from 11,336 to 6,084 MiB, with 5,825 MiB free, and Strata kept
  514 of its 3,151 expert slots. Its lowest expert cache is 1,024 MiB.
- Taking it back took 0.5 s.

Qwen4 with memory lent, measured with `quick-strata.py` from run 1 (thinking off, draft layer on). Raw rows:
`records/out-lend.txt`.

| Lent | Slots | Card (MiB) | Story (t/s) | Code (t/s) | Reading 4K / 17K (t/s) |
|---|---|---|---|---|---|
| none | 3,151 | 11,338 | 83.3 | 98.6 | 1,573 / 1,772 |
| 3 GB | 1,799 | 8,646 | 80.0 | 86.7 | not measured |
| 5.7 GB | 514 | 6,086 | 68.9 | 68.8 | not measured |

Writing holds up. Reading speed with memory lent was not measured.

One thing to know when reading `out-lend.txt`: in the two rows with memory lent, Strata took all but 5 tokens of each
prompt from its conversation cache (`prompt_tokens` 5, `cache_tokens` 4,135 and 17,206), so the reading figures it
prints for those rows (44, 46, 50 and 42 t/s) are the rate over 5 new tokens, not reading speeds, and are left out of
the table. A test that reads a long prompt from nothing while memory is lent is still to be run.

## Patchbay borrows the memory

Patchbay was changed so that a machine can name a lender: a URL and an amount of memory. Before it starts ComfyUI on
a busy card, it asks Strata for that much, counts the card as free once that much is free, stops ComfyUI after one
idle minute in place of ten, then gives the memory back. The box's entry is `lend: {url: http://<your-box>:8001, mib:
6656}`. Patchbay is our own app and is not in this repository.

- One picture beside Strata took 30 s: 10 s to start the picture server, 11 s on the box.
- Two requests of 2 pictures each, queued together: 4 pictures in 90 s.
- The memory came back each time (card at 11,338 MiB after).

## Qwen4 tests the picture model

Qwen Code on a second computer, Qwen4 on Strata with memory lending on. The prompt is `picture-test/prompt.txt`. The
skill it was given is `picture-test/skills/make-pictures/SKILL.md`: how to ask Patchbay for pictures, and the
settings Z-Image Turbo takes. Qwen Code needs `model.generationConfig.modalities.image: true` in the folder's
`.qwen/settings.json` (`picture-test/qwen-settings.json`), or it refuses to open pictures for this model. Started with
`picture-test/run-qwen.sh z-image-eval`.

- It started at 16:12:36, wrote its report at 16:29 and its showcase page at 16:31. About 19 minutes.
- What it decided: it made all 24 steps first, chose a shape for each test (square 11, wide 9, sheet 2, square2k 1,
  small 1; no seeds), then wrote `runall.sh`, a loop that sent the 24 requests one after another, each waiting for its
  picture. No batches, no remakes.
- Times: 15 to 39 s per request as `pb run --wait` saw it (87 s at 2048 x 2048); on the box 6 to 18 s per picture,
  79 s at 2048 x 2048. ComfyUI stayed up 11 min 20 s with Strata's memory lent the whole time.
- The card during the job: 6,090 to 11,898 MiB, power peak 172 W, average 109 W (`records/card-z-image-eval.csv`).
- Its overall score for the picture model: 7.4 out of 10, from scores of 2 to 9. By its account strong on photos,
  portraits and short sign text ("FRESH BAKERY", "OPEN LATE", "THE LONG WAY HOME" all spelled right), weak on
  counting (balloons), chess pieces (no rooks), placement and labels (planet names garbled).
- We checked 4 pictures by eye. Its descriptions of the book cover, the chess board and the solar system are right,
  with two counting slips of its own: the balloons have a fourth red one half hidden (it said 3 red), and three
  planets have rings (it said two).

Its 24 pictures, with its own score for each (the times are its own, as `pb run --wait` saw them):

| Picture | What it tests | Shape | Time | Its score |
|---|---|---|---|---|
| t01 | matte black mug | `square` | 39 s | 9 |
| t02 | waffle stack | `wide` | 21 s | 7 |
| t03 | misty forest | `wide` | 27 s | 8 |
| t04 | elderly fisherman | `square` | 25 s | 9 |
| t05 | woman with hand on face | `square` | 24 s | 8 |
| t06 | bakery storefront | `wide` | 21 s | 8 |
| t07 | book cover | `square` | 24 s | 9 |
| t08 | neon sign | `sheet` | 18 s | 9 |
| t09 | balloon count | `square` | 24 s | 4 |
| t10 | animal placement | `wide` | 24 s | 5 |
| t11 | chess rooks | `square` | 24 s | 2 |
| t12 | guitar hands | `square` | 25 s | 6 |
| t13 | holding a cup | `wide` | 24 s | 8 |
| t14 | corgi running | `wide` | 24 s | 9 |
| t15 | chameleon macro | `square` | 24 s | 9 |
| t16 | gothic cathedral | `square2k` | 87 s | 9 |
| t17 | futuristic skyline | `wide` | 24 s | 8 |
| t18 | watercolor sailboat | `wide` | 22 s | 8 |
| t19 | pixel art game scene | `sheet` | 18 s | 8 |
| t20 | art deco poster | `square` | 24 s | 9 |
| t21 | mirror reflection | `square` | 24 s | 7 |
| t22 | busy farmers market | `wide` | 24 s | 8 |
| t23 | solar system infographic | `square` | 24 s | 4 |
| t24 | dragonfly macro at small shape | `small` | 15 s | 6 |

## Files

| File | What it is |
|---|---|
| `records/out-lend.txt` | Qwen4's speed with 512, 3,584 and 6,656 MiB reserved |
| `records/card-z-image-eval.csv` | The card's memory, power and load once a second during the picture test |
| `picture-test/prompt.txt`, `skills/`, `qwen-settings.json`, `run-qwen.sh` | What Qwen4 was given, and how it was started |
| `picture-test/output/report.md` | Its report: its plan, every picture's prompt, what it sees, its score, and its summary |
| `picture-test/output/runall.sh`, `timings.log`, `runlog.txt` | The loop it wrote, and what that loop printed |
| `picture-test/output/showcase/index.html` | The showcase page it made. Its pictures are not in this repository; the results page has the page with them |

The 24 pictures are not here. They are on the episode's results page, with the showcase page that works.
