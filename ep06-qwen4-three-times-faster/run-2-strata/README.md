# Run 2: Strata 0.2.28 on the same files

Strata's page for this model: [huggingface.co/strata-engine/Qwen4-35B-A3B-Strata](https://huggingface.co/strata-engine/Qwen4-35B-A3B-Strata). We pointed it at the Unsloth UD-Q4_K_XL files already on the box, so nothing was downloaded except Strata's own Qwen4 engine (0.1.75.1, CUDA).

## The speed test (32K context, thinking off)

```bash
strata launch --model-path <folder with the two GGUF files> --family qwen4-35b-a3b --model ud-q4_k_xl \
  --data-dir <a folder with 27 GB free> --context 32k --vision off --thinking off --tune skip \
  --listen 127.0.0.1 --port 8001
```

On the first start it checks the files, then writes 27 GB of prepared files into the data folder. Our first try failed because the default folder's disk had 12 GB free.

| Test | llama.cpp's best | Strata |
|---|---|---|
| Story, writing | 38.1 tokens a second | 74.5 |
| Code, writing | 44.8 | 73.5 |
| Writing after the 4K prompt | 40.7 | 69.1 |
| Writing after the 17K prompt | 39.6 | 73 |
| Reading the 17K prompt (17,210 tokens, nothing reused) | 932 tokens a second | 1,831, in 9.4 s |
| Card memory | 11.3 GB | 11.3 GB |

Things to know:

- The 4K prompt was the first long prompt after the start and read at only 347 tokens a second while Strata's prompt kernels warmed up.
- The card ran at 99% and 164 W while writing.
- Strata's drafting here is suffix lookup (46% of drafts accepted on the story). It did not use the model's MTP head.
- It thought before answering (777 thinking tokens on the story) although it was started with `--thinking off` and the chat app asked for thinking off.
- It names the model `qwen4-35b-a3b-ud-q4_k_xl`.

## The app runs (128K context, thinking on)

```bash
strata launch --model-path <folder with the two GGUF files> --family qwen4-35b-a3b --model ud-q4_k_xl \
  --data-dir <the same data folder> --context 128k --vision off --thinking on --effort high --tune skip \
  --listen 127.0.0.1 --port 8001 --yes
```

We ran both with `--no-api-key` on a private network address. Strata warns that without a key anyone who can reach the port can use the model and its file tools, so the commands above leave it out.

## The one settings change

After two puzzle tries ended inside the model's thinking with no answer, we added one line to Strata's installed settings for the model and restarted:

```json
"reasoning_close_retry": true
```

[`strata-settings-as-installed.json`](strata-settings-as-installed.json) is the file as Strata wrote it, and [`strata-settings-with-close-retry.json`](strata-settings-with-close-retry.json) is the one the app runs used from the third puzzle try on. On that try the model thought for 7,873 tokens and finished, so the retry never fired.

`--tune quick` measured nothing: Strata skips its tuner for this model.

## Files

| File | What it is |
|---|---|
| `strata-launch.log` | What the first launch printed: the engine check, the file check, the preparing step |
| `strata-ud-q4_k_xl-32k.engine.log` | The engine's own log for the speed test: how many experts sit on the card, the hit rates, and the line for the 17,210-token read |
