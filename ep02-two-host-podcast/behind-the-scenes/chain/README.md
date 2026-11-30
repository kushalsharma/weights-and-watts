# The script chain

Turns a long document into a script for two hosts, written in several passes and saved as `episode.json` (the format in `../SCHEMA.md`). Run everything from the `ep02-two-host-podcast/` folder.

## Write an episode

```
python3 chain/chain.py sources/<document>.md --minutes 15 --out episodes/<slug>
```

- `--minutes` is the length you want. `--wpm` is how fast the voice talks (default 153). Words = minutes × wpm. The 153 came from `wc -w` on the old script, which also counts the `A:` and `B:` labels; counted the way this chain counts (spoken words only) the old voice ran at about 144, so pass `--wpm 144` if the episode has to fit the old voice exactly.
- A stopped run carries on from the last saved pass when you run the same command again.
- `--redo <pass>` runs that pass again and every pass after it. `--stop-after <pass>` stops early so you can read a pass before the next one runs.
- The command exits non-zero if the lint or the grounding check fails. The files are still written so you can see why.

The folder ends up with:

| File | What it is |
|---|---|
| `01-brief.json` … `06-spoken.json` | The saved result of each pass |
| `grounding.json` | Every factual claim in the close, with the quote from the source that backs it |
| `episode.json` | The finished script, in the shared format |
| `lint.json` | The lint report |
| `script.txt` | The old line format, for `podcast.py` |
| `gemini-1.txt`, `gemini-2.txt` | Gemini two-speaker markup, split into two requests |
| `calls.jsonl`, `raw/` | A log of every model call, and each prompt and reply in full |
| `run.json` | Settings, word count and how many model calls it took |

## The passes

1. **brief**: notes on the source. Themes, key points with an exact quote each, surprises, places two readers could disagree, terms to explain, and how each name, number and abbreviation is said aloud. Code checks the quotes are really in the source.
2. **outline**: 5 to 7 segments with minutes and a word budget each, the two hosts' different angles, what is held back and when it comes out, one planned tangent, and the point the conversation is heading to. Code makes the minutes add up and sets each budget.
3. **draft**: one model call per segment, with the script so far in front of it. No introductions or "welcome back" after the opening.
4. **critique**: an editor's checklist (hook, coverage, grounding with the close held strictest, repetition, agreement without tension, shape, budget, what the ear can follow), given word counts and repeated phrases that code has measured.
5. **revise**: a rewrite from the critique. Any segment that misses its word target, or trips a check, is sent back on its own, up to twice.
6. **spoken**: the script rewritten as a transcript of speech: fillers, response words, a sentence cut off and picked up by the other host, backchannels with an anchor word, everything spelled as said, and only `[laugh]`, `[sigh]`, `[pause]` in brackets. Reactions are kept sparse. Code then drops any backchannel that breaks a rule, thins them if there are too many or too many alike, and sends failing segments back, up to twice.
7. **ground**: a model lists every factual claim in the closing segment with an exact quote from the source. Code searches the source for each quote. If a claim has no real quote, the close is revised and made spoken again, up to twice; if it still fails, the run fails.

A run is 6 model calls plus one per segment (12 for six segments). Retries, fix calls and close rewrites come on top: the first full run on the regression document took 14 calls and about ten and a half minutes of model time. `calls.jsonl` lists every call; if passes were redone in the same folder, it and `run.json` count those too.

The prompts are plain text files in `prompts/`. `_show.md` holds the format and the rules for the hosts, and is included in most of the others. Edit the prompts, then `--redo` the pass.

### What code checks in the grounding pass, and what it doesn't

Code proves that each quote is in the source (ignoring case, line breaks, curly versus straight quote marks, and markdown `*` and `` ` ``) and is at least three words long, and that every line of the close was looked at. Whether the quote really supports the claim, and whether every claim was listed, rests on the model.

## The model

By default the chain calls Claude Code's headless mode, `claude -p`, with the prompt on stdin. That uses the subscription the machine is signed in to; no key is needed. It runs from an empty temporary folder with tools and project settings turned off, so nothing but the prompt reaches the model.

To use something else, set `PODCAST_LLM_CMD` to any command that reads a prompt on stdin and prints the reply:

```
PODCAST_LLM_CMD="ollama run qwen3:32b" python3 chain/chain.py ...
```

## Lint

```
python3 chain/lint.py episodes/<slug>/episode.json
```

Writes `lint.json` beside the episode and exits non-zero if anything fails. No model is involved. It checks:

- **Schema** (`SCHEMA.md`): the top-level fields and both hosts; segment ids, minutes and `words = minutes × wordsPerMinute`; turns numbered from 1 with no gaps, each in a real segment, speaker `A` or `B`.
- **Spelled for speech**: no digits, no symbols (`%`, `&`, `/` and the like, or parentheses), no words in all capitals (initials are written `G P U`).
- **Brackets**: only `[laugh]`, `[sigh]`, `[pause]`.
- **Backchannels**: one to four words, directly after a main turn, spoken by the other host.
- **Anchors**: one word, present in the turn the backchannel reacts to.
- **Alternation**: main turns alternate; a host takes two in a row only with a backchannel between.
- **Labels**: no "Host A" or "Speaker 1" inside the spoken text. (Code cannot tell whether a host has been given a name; the critique pass is asked to.)
- **Banned phrases**: the list in `banned-phrases.txt`. Lines starting `@after-first:` are allowed in the first segment only, so "welcome to the deep dive" passes there and nowhere else.
- **Turn lengths**: reports the share of main turns under 8 words and the longest turn. Fails if the longest is over 90 words or fewer than 15% are short.
- **Budget**: the words in main turns are within 10% of each segment's budget and of the total.
- **Backchannel rate**: at most 4 a minute, over the episode and inside each segment.
- **Backchannel variety**: no one wording is more than 40% of them (applied once there are at least 5).

It also prints notes that never fail the lint, such as a missing "welcome to the deep dive" or an anchor word that appears twice in its turn.

Words are counted as `wc -w` would: split on spaces, bracket sounds left out, so "forty-five" is one word.

## Adapters

```
python3 chain/adapters.py episodes/<slug>/episode.json
```

- `script.txt`: `A: ...` / `B: ...`, one main turn per line under a `#` header, bracket sounds removed, backchannels dropped.
- `gemini-1.txt`, `gemini-2.txt`: `Speaker 1:` is host A and `Speaker 2:` is host B. A backchannel is folded into the other host's line between pipes right after its anchor word; if that host carries on afterwards, the two turns become one line. `[laugh]`, `[sigh]`, `[pause]` become `<laugh>`, `<sigh>`, `<short pause>`. The split is at the segment boundary nearest the middle by word count, because one Gemini request stops near 10.9 minutes. The command warns, and exits non-zero, if either half would run longer than that.

## Rubric

```
python3 chain/rubric.py sources/<document>.md <script-1> <script-2> --names old new --out episodes/<slug>/rubric.json
```

Scores both scripts from 1 to 5 on hook, coverage of the source, tension between the hosts, speech-likeness, grounding and pacing, using the same model command as judge. The judge sees the scripts as "X" and "Y" with comment lines removed, and is asked twice with the order swapped; the result is the mean of the two.

**This is weak evidence.** A model is judging scripts a model wrote, twice. It can show a big gap or a regression. It cannot show that an episode is good to listen to; only listening can.
