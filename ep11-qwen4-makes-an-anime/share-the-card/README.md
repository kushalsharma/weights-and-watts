# Share the card

Two small pieces from the episode, for anyone who wants a Strata language model and another model to take turns on
one graphics card.

- [`share-card.sh`](share-card.sh): asks Strata to lend card memory, runs one job under a lock, and gives the memory back.
- [`SKILL.md`](SKILL.md): teaches a coding agent to use the script.

Patchbay, our own app for running models, does the same borrowing by itself. It is not in this repository.

## What you need

- A Linux machine with an NVIDIA card, and `bash`, `curl`, `flock` and `nvidia-smi`.
- Strata serving a model, started with its elastic setting on (`--vram-elastic on`). Episode 7's
  [run 2](../../ep07-qwen4-95-and-pictures/run-2-shared-card/) shows how we set that up.
- A program that wants the card: a picture, video or speech model.

## Use it

On the machine with the card:

```bash
chmod +x share-card.sh
./share-card.sh status
./share-card.sh run -- <your command>
```

`run` takes the lock, borrows the memory, runs the command, and gives the memory back, also when the command fails
or is stopped. A second `run` started meanwhile waits for the first.

If Strata does not listen on `http://127.0.0.1:8001`, say where:

```bash
STRATA_URL=http://<your-box>:8001 ./share-card.sh run -- <your command>
```

The other settings and the exit codes are at the top of the script.

## Give it to an agent

Copy this folder to where your agent looks for skills. For OpenCode that is `.opencode/skills/share-the-card/` in the
folder you start it from. The skill tells the agent to start every card job through the script, to wait while a job
runs, and what each exit code means.

## What it did on our card

RTX 3060 12 GB, Qwen4-35B-A3B on Strata, 14 December 2026.

| | |
|---|---|
| Card before a loan | 11,345 MiB used, 567 MiB free |
| Card during a loan | 6,049 MiB used, 5,862 MiB free |
| Strata's expert slots on the card | 3,173, and 514 while lent |
| Lending, through this script | 39 to 111 ms |
| Giving back, through this script | 125 to 516 ms |

What the sharing cost in the episode's run, with a 14B video model as the other program:

| | |
|---|---|
| Qwen4 writing, all its memory | 97.5 tokens a second |
| Qwen4 writing, memory lent, nothing rendering | 61.7 tokens a second |
| Qwen4 writing, memory lent, video rendering | 37.8 tokens a second |
| One video step, Qwen4 quiet | 23.3 s |
| One video step, Qwen4 working | 45.5 s |

So the memory is shared, and so is the card's compute. A job runs at its own speed only while the language model waits.

## What we tested

On that card, with Strata serving:

- A job runs with the memory lent, and the memory is back afterwards.
- A failing job's exit code comes back, and the memory is back afterwards.
- A second job started with `--no-wait` while the first holds the card exits with 75.
- A second job started without it waits, then runs.
- With Strata unreachable, the job does not start, and the exit code is 69.
- A job stopped part way is ended, and the memory is back.
- Qwen4 in OpenCode, given the skill, ran one job through the script over SSH, waited for it, and reported the loan.

## What we did not test

- Waiting for room while Strata's picture reader is on the card.
- A machine with more than one card. The script reads the first card only.
- Any engine other than Strata. The script speaks to Strata's `POST /v1/vram`.
