---
name: share-the-card
description: Run a program on a graphics card that Strata is already using. Use it before starting any picture, video, speech or other GPU job on a machine where a Strata language model fills the card. The script borrows memory from Strata for the job, keeps two jobs off the card at once, and gives the memory back.
---

# Share the card

A Strata language model fills most of the card. Another program cannot start beside it until Strata lends memory.
`share-card.sh` in this folder does the borrowing, the locking and the giving back.

If you are the language model running on that Strata: the card is full because of you. That is expected. Do not stop
Strata. Borrow from it.

## The one rule

Start every job that uses the card through the script. Never start one directly.

```bash
./share-card.sh run -- <command> [args...]
```

It does four things in order:

1. Takes the card's lock, so only one job uses the card at a time. A second job waits for the first.
2. Asks Strata to lend memory. Strata keeps working with fewer experts on the card.
3. Runs the command.
4. Lets Strata take its memory back, also when the command fails or is stopped.

The command's own exit code comes back.

## Where to run it

On the machine that has the card. If you work from another machine, run it there over SSH:

```bash
ssh <box> 'STRATA_URL=http://<address>:8001 ~/share-the-card/share-card.sh run -- <command>'
```

`STRATA_URL` is where Strata listens. The default is `http://127.0.0.1:8001`.

## While a job runs, wait

The memory is lent, but the card's compute is shared. If you keep reading, thinking or writing while the job renders,
both get slower. On our card one step of a video model took 23.3 s with the language model quiet and 45.5 s with it
working.

So start the job, wait for it to end, then go on. For a long job, start it in the background, and sleep or poll
without writing anything in between.

## Other commands

```bash
./share-card.sh status      # the card's memory now, and whether a job holds the lock
./share-card.sh lend        # borrow without running anything (6656 MiB unless you give a number)
./share-card.sh back        # give the memory back
```

Use `lend` and `back` only for a program you cannot start through `run`. Always pair them.

## Options for run

- `--mib N`: how much to ask Strata for. Default 6656. Strata gives what it can and says how much is free.
- `--need N`: how much free memory the job needs before it starts. Default is 1024 less than `--mib`, because
  Strata's picture reader can hold about 1 GB of the card for a while after it reads a picture.
- `--no-wait`: do not wait for the lock. Exit 75 at once if another job has the card.

## What the exit codes mean

| Code | Meaning | What to do |
|---|---|---|
| the command's | The job ran. | Read its output. |
| 75 | The card is busy: another job has the lock, or not enough memory came free in three minutes. | Wait and try again. Do not start the job another way. |
| 69 | Strata could not lend: it is not running, or was started without its elastic setting. | Tell the user. Do not start the job. |
| 64 | The script was called wrongly. | Fix the call. |

## If something goes wrong

- The card stays nearly empty after a job, and Strata is slow: the memory was not given back. Run `./share-card.sh back`.
- The script itself was killed hard: its job may still be running, and the memory is still lent. End the job, then
  run `./share-card.sh back`.
- Never delete the lock file while a job is running.
