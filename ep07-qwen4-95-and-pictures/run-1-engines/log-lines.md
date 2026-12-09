# The log lines the episode quotes

Each line as the server wrote it, with the file and line number in `server-logs/` or `records/`. The home folder is
written `<home>`.

## Ollama 0.40.14 does not know Qwen4

`serve-ollama-default.log`, line 40:

```
llama_model_load: error loading model: error loading model vocabulary: unknown pre-tokenizer type: 'qwen4'
```

## Ollama 0.40.21 picks a 4,096-token context and refuses the 4,140-token prompt

`serve-ollama-v21-default.log`, line 9:

```
time=2026-12-07T05:08:51.885+05:30 level=INFO source=routes.go:2624 msg="vram-based default context" total_vram="11.6 GiB" default_num_ctx=4096
```

Line 499:

```
srv    send_error: task id = 927, error: request (4140 tokens) exceeds the available context size (4096 tokens), try increasing it
```

## Ollama's own split between the processor and the card

`records/quick-ollama-v21-ctx32k-b4096.json`, what `ollama ps` printed:

```
qwen4-ud-q4kxl:latest 275f1ecdedde 22 GB 53%/47% CPU/GPU 32768 llamacpp 4 minutes from now
```

## Strata without the draft layer (32K)

`serve-strata-base32k.last.log`, lines 29, 72, 75 and 77:

```
strata generate: expert cache 3613 slots, 7.03 GiB of VRAM; policy is
strata serve: prompt 47 tokens = 0 reused + 47 read in 334 ms (140.9 tok/s), 581 generated in 7958 ms (73.0 tok/s), drafts accepted 6 of 26, 1 checkpoints
strata serve: suffix drafts: 13 windows, 6 of 26 drafts accepted
strata serve: prompt 63 tokens = 0 reused + 63 read in 450 ms (140.1 tok/s), 381 generated in 5139 ms (74.1 tok/s), drafts accepted 54 of 94, 1 checkpoints
```

## Strata with the draft layer (32K)

`serve-strata-mtp-on.last.log`, lines 16, 30, 74, 79 and 92:

```
strata mtp: draft layer loaded (native Q8_0/Q8_0), 931 MiB of VRAM (experts 816, dense 66), files read in 0.29 s (3038 MiB/s)
strata generate: expert cache 3141 slots, 6.11 GiB of VRAM; policy is
strata serve: prompt 47 tokens = 0 reused + 47 read in 331 ms (141.8 tok/s), 552 generated in 6568 ms (84.0 tok/s), drafts accepted 202 of 295, 1 checkpoints
strata serve: prompt 63 tokens = 0 reused + 63 read in 456 ms (138.2 tok/s), 382 generated in 3991 ms (95.7 tok/s), drafts accepted 225 of 276, 1 checkpoints
strata serve: prompt 17211 tokens = 0 reused + 17211 read in 9011 ms (1910.1 tok/s), 150 generated in 1621 ms (92.5 tok/s), drafts accepted 78 of 92, 1 checkpoints
```

The help text's line on the draft layer, as the run record has it: off "on a card of 12 GB or less" unless asked for.

## Deep in a 91K-token prompt (128K)

`serve-strata-128k-mtp-on.log`, lines 1319 (draft layer off) and 1498 (on):

```
strata serve: prompt 91437 tokens = 0 reused + 91437 read in 53269 ms (1716.5 tok/s), 254 generated in 3671 ms (69.2 tok/s), drafts accepted 32 of 84, 6 checkpoints
strata serve: prompt 91437 tokens = 0 reused + 91437 read in 53859 ms (1697.7 tok/s), 235 generated in 2679 ms (87.7 tok/s), drafts accepted 120 of 140, 6 checkpoints
```

## Strata on the calculator job (64K)

`serve-agent-strata-mtp-high.engine.log`, line 32:

```
strata generate: expert cache 3199 slots, 6.22 GiB of VRAM; policy is
```
