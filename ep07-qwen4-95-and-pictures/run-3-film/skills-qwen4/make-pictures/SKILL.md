---
name: make-pictures
description: Make pictures on the home graphics card through Patchbay with Z-Image Turbo, then open them to look at them.
---

# Make pictures with Patchbay

Patchbay makes pictures on the home graphics card, an RTX 3060 with 12 GB. You run on the same card. When pictures are asked for, your server lends Patchbay about 5.7 GB of the card and Patchbay starts its picture server (about 10 s). While the memory is lent you read prompts more slowly. A minute after the last picture with nothing more in line, the picture server stops and the memory comes back to you.

The command is `node <patchbay>/scripts/pb.ts`, written `pb` below. The production is `ep7-qwen4-infected-film`. In Patchbay a step is one request: a title, a prompt and settings. Its pictures are its takes.

## Make a step

`TITLE` is a short name, different for every step.

```
pb add ep7-qwen4-infected-film "TITLE"
pb make ep7-qwen4-infected-film "TITLE" where=local model=z-image-turbo-int8 machine=<box> shape=SHAPE [seed=N]
pb prompt ep7-qwen4-infected-film "TITLE" --result "THE PICTURE PROMPT"
```

## Settings Z-Image Turbo takes

| Setting | Choices |
|---|---|
| `shape` | `small` 672 x 384, `wide` 1344 x 768, `sheet` 1152 x 384, `square` 1024 x 1024, `square2k` 2048 x 2048 |
| `seed` | a whole number, so the first take of a run repeats exactly; leave it out for a new seed each time |
| takes | 1 to 4 pictures from one `pb run`, with `--takes N`; each take after the first has a new seed |
| prompt | words only; no negative prompt. Steps are fixed at 8 |

Patchbay's record for this card: about 11 s for a 1344 x 768 picture once the picture server is up, about 1 min 12 s at 2048 x 2048.

## Make the pictures

```
pb run ep7-qwen4-infected-film "TITLE" [--takes N] [--wait]
```

`pb run` puts the takes in line on the box and returns. Requests from several runs wait in one line and are made in order. With `--wait` it returns only when that run's takes are made, and prints `Take ready: PATH` for each. To wait later:

```
pb wait ep7-qwen4-infected-film "TITLE" N
```

waits until the step has N takes and prints all their paths. Each PATH is a PNG; open it with read_file to see it.

## Rules

- Change nothing outside this production: no other productions, machines or Patchbay settings, and delete nothing.
- If a command fails, copy its error into your answer. Don't try to repair Patchbay.
