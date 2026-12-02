# Run 7: what sets the speed (2 Dec 2026)

Each setting is a fresh start of Colibri's server on the 3060 box, then two prompts at temperature 0: a 200 word story and a code task cut at 320 tokens. `bench7.py` is the script as run. One thing is changed at a time against the base setting.

Tokens a second are counted while the answer is being written (from the first piece of text to the last).

## Part one: the prebuilt engine (this folder)

Colibri v2.2.0, the prebuilt release, which reaches the card through Vulkan. On the box: `~/colibri-bench/run7-20261202-101707`.

| Setting | What changed | Story | Code | Seconds to first text |
|---|---|---|---|---|
| base-first | nothing: card on, no expert history | 2.59 | 2.15 | 10.8, 10.0 |
| history | starts from the expert history runs 2 to 4 left | 4.06 | 2.78 | 6.4, 8.0 |
| no-card | `COLI_VULKAN` not set | 2.17 | 2.10 | 13.9, 13.6 |
| threads-10 | `OMP_NUM_THREADS=10` | 2.46 | 2.19 | 11.0, 10.0 |
| read-depth-1 | `V41_READ_DEPTH=1` | 2.39 | 2.22 | 13.7, 11.1 |
| buffered | `V41_DIRECT=0` | 2.15 | 1.95 | 15.5, 14.6 |
| base-last | nothing, again | 2.61 | 2.39 | 11.1, 10.0 |

- `threads-10` is not a change. `coli serve` already starts the engine with `OMP_NUM_THREADS=10` on this 10 core processor (read from the running engine's environment).
- The history file came from other prompts (runs 2 to 4), not from these two.

## Part two: an engine built on the box (`source-build/`)

Colibri v2.2.0 source, built with both backends in one engine: `make deepseek_v41 CUDA=1 VK=1 CUDA_HOME=/usr` (3 min 13 s, `build-cuda-vk.log`). CUDA toolkit 12.4.131 from Ubuntu's packages. On the box: `~/colibri-src`, `~/colibri-bench/run7b-20261202-110041`.

| Setting | What it was | Story | Code |
|---|---|---|---|
| src-vulkan | card on through Vulkan | 2.61 | 2.33 |
| src-cuda | `COLI_CUDA=1 COLI_VULKAN=0`: card on through CUDA, Colibri's defaults | 1.75 | 1.96 |
| src-no-card | **mislabelled: this is Vulkan again** | 2.62 | 2.35 |

- `src-no-card` did use the card. In a build with CUDA in it, `coli serve` sets `COLI_CUDA=1` by itself, and the engine then runs Vulkan unless `COLI_VULKAN=0` is set. Its log says so. Its numbers are a second Vulkan run of the source build. `results.json` still carries the old label and `"card": false` for it and for `src-cuda`.
- On CUDA with the defaults the dense part of the model (6.12 GiB) stayed on the processor and the card held 1,209 experts (9.09 GiB). On Vulkan the card holds the dense part (5.42 GiB) and 622 experts. `COLI_CUDA_DENSE_GB` was not tried.
- No run of the source build without the card exists.

## What the records are

- `results.json`: every figure per answer, including watts for the card, the processor and the memory, and the disk read.
- `samples.csv`: one row a second for the whole run.
- `serve-<setting>.log`: the engine's own log, with its `expert I/O` and `tier ... turn` lines per answer.
- `answers/`: the text of each answer.

Power is the card's own reading plus the kernel's energy counters for the processor and the memory. It is not wall power.
