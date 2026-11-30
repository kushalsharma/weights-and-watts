# The episode file

Every stage after the script chain reads one file, `episode.json`. The chain writes it; the lint, the adapters and the measuring harness read it. Nothing else is shared between them.

```json
{
  "title": "The Echo of Lazarus: the Bible, version three",
  "source": "sources/echo-of-lazarus-bible-v3.md",
  "minutes": 15,
  "wordsPerMinute": 153,
  "hosts": {
    "A": { "role": "the one who has read it", "angle": "..." },
    "B": { "role": "the one hearing it for the first time", "angle": "..." }
  },
  "segments": [
    { "id": 1, "title": "The hook", "minutes": 1.5, "words": 230, "goal": "..." }
  ],
  "turns": [
    { "n": 1, "segment": 1, "speaker": "A", "text": "I want you to picture a woman at her desk. [pause] It's eleven at night.", "backchannel": false, "anchor": null },
    { "n": 2, "segment": 1, "speaker": "B", "text": "Mm-hm.", "backchannel": true, "anchor": "desk" },
    { "n": 3, "segment": 1, "speaker": "B", "text": "And she is not at dinner.", "backchannel": false, "anchor": null }
  ]
}
```

## Rules for `turns`

- `speaker` is `"A"` or `"B"`. Hosts are never named in the text.
- `text` is what is said, spelled as it should be spoken: numbers, initials and symbols written out ("twenty-three hundred", "G P U").
- Sounds that are not words go inline in square brackets, from this list only: `[laugh]`, `[sigh]`, `[pause]`. Nothing else in square brackets.
- A **backchannel** is a short reaction from the listening host while the other is still speaking ("Mm-hm.", "Right.", "Oh no."). It has `backchannel: true`, at most four words, and comes directly after the main turn it reacts to. `anchor` is a word that appears in that main turn: the reaction lands just after it. Its `speaker` is the other host.
- Main turns (not backchannels) alternate speakers, with one exception: a host may take two main turns in a row only when a backchannel sits between them.
- `n` counts from 1 with no gaps. `segment` is the `id` of an entry in `segments`.

## Rules for `segments`

- `words` is the budget for the segment's main turns: `minutes × wordsPerMinute`, rounded.
- The last segment is the close. Every factual claim in it must be traceable to the source.

## What each reader does with it

| Reader | Uses | Drops |
|---|---|---|
| Line format for `podcast.py` (`A: ...` / `B: ...`) | Main turns, with bracket sounds removed | Backchannels, anchors |
| Gemini two-speaker markup | Main turns; backchannels folded into the other host's line between pipes after the anchor word; `[laugh]` as `<laugh>`, `[sigh]` as `<sigh>`, `[pause]` as `<short pause>` | Nothing |
| Measuring harness | Main turns as the reference text and the order of speakers | Bracket sounds |
