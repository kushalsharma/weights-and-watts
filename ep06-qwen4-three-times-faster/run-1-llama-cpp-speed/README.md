# Run 1: how fast llama.cpp can go on this card

6 December 2026, on the box in the episode's README. One setting changed at a time, each against the baseline. `quick.py` asks a running server four things: a story and a code answer, and two long prompts (4,140 and 17,211 tokens) for reading speed. Thinking off, temperature 0. The long prompts were our own working notes and are not in this folder; `quick.py` takes any long text file.

`serve-mume.sh` is episode 5's server script ([`../../ep05-qwen4-35b-a3b/run-1-setup/`](../../ep05-qwen4-35b-a3b/run-1-setup/)). Mume is our own chat app; rows marked "(Mume)" had the same four prompts sent through its local chat, with the server run by `serve-test.sh`. `test.sh` also calls `powerlog.sh`, which is in [episode 5's folder](../../ep05-qwen4-35b-a3b/run-3-agent-tests/powerlog.sh).

`records/` has what `quick.py` and the power logger wrote, `server-logs/` each server's own log, named by the label in the table.

## Baseline (6 Dec, 09:55)

`serve-mume.sh` as it is: UD-Q4_K_XL, llama.cpp b12977, every expert on the processor (`--cpu-moe`), 32K context,
default batch sizes (2048 / 512).

| Test | Prompt tokens | Reading (t/s) | Writing (t/s) | Wall |
|---|---|---|---|---|
| story | 47 | 58 | 25.2 | 21.7 s |
| code | 63 | 22 | 25.2 | 17.8 s |
| long 4K | 4,140 | 100 | 24.9 | 47.4 s |
| long 17K | 17,211 | 95 | 24.6 | 186.5 s |

Card memory in use: 5.3 GB of 12.

## Found on the box

- **The card runs on 4 PCIe lanes, not 16** (`nvidia-smi -q`: link width 4x of 16x, PCIe gen 3 at most). With the
  experts in system memory, llama.cpp sends expert weights over that link to read a long prompt, so reading speed is
  capped by it. This is the likely reason for 95 t/s against the ~780 t/s one 3060 owner reports.
- llama.cpp b12977 already has `--moe-cache-mib`, `--n-cpu-moe`, `--fit` and MTP drafting.
- 234 GB free on the model disk, so other quantisations fit.

## Tests, one at a time

| # | Change | Why | What to watch |
|---|---|---|---|
| 1 | Bigger reading batch: `-ub 2048`, then `-ub 4096 -b 4096` | Fewer trips over the x4 link per long prompt | Reading speed on 4K and 17K, card memory |
| 2 | Experts on the card: `--n-cpu-moe` 32, 30, 28, 26, 25 | Run 02 had 30.9 t/s at 30; one 3060 owner uses 25 | Writing speed until the card is full |
| 3 | Expert cache: `--moe-cache-mib` 2048, 4096, 6144 (with `--cpu-moe`, then with #2's best) | Reported 1.6 to 2.2x on other cards; a PCIe x4 3060 report found it can hurt | Writing speed and cache hit rate in the log |
| 4 | Threads: `-t 10 -tb 20`, `-t 8` | 10 real cores; the default may oversubscribe | Writing speed |
| 5 | KV cache `q8_0` and flash attention on | Frees card memory for more experts | Card memory, then retry #2 |
| 6 | MTP drafting: 1 draft, 2 drafts | Run 02 had 25.7 t/s with 2; others report gains with 1 | Writing speed on story and code |
| 7 | Smaller builds: UD-IQ4_XS, UD-IQ3_XXS (download) | More layers fit on the card; the 44 t/s 3060 report uses IQ4_XS | Speed, plus a quick quality check |
| 8 | Context: 32K, 128K, 262K | Qwen4 keeps a KV cache on 10 of 40 layers, so long context should be cheap | Card memory, speed at depth |
| 9 | Newest llama.cpp build | Fixes land daily | Same tests as baseline |
| 10 | Strata 0.2.28 (viewer suggestion) | Reported much faster on long prompts | All four tests |
| 11 | ik_llama.cpp | Its own MoE offload paths | All four tests |
| 12 | Card in a x16 slot | Removes the x4 cap; needs the box opened | Reading speed above all |

Each test restarts the server with only that change, runs `quick.py`, and logs card and processor power as run 02 did.

## Results

| When | Label | Setting | Link | Reading 17K (t/s) | Reading 4K (t/s) | Writing, story (t/s) | Card memory (GB) | Card power (W, avg) |
|---|---|---|---|---|---|---|---|---|
| 6 Dec 13:28 | strata (Mume) | Strata 0.2.28 (engine 0.1.75.1, CUDA 13) on our UD-Q4_K_XL files, 32K, `--vision off --thinking off --tune skip` | x16 | 1,831 | 347 (first long prompt, cold) | 74.5 (code 73.5) | 11.3 | |
| 6 Dec 13:20 | ik-ref-rtr (Mume) | ik_llama.cpp, `-ub 4096 -b 4096 -rtr`, all experts on the processor | x16 | 341 | not run | 27.5 (26.4 after 17K) | 8.5 | |
| 6 Dec 13:07 | ik-best-ub2048-ncmoe34 (Mume) | ik_llama.cpp, `-ub 2048 -b 2048 --n-cpu-moe 34`, MTP 1 | x16 | 658 | not run | 31.7 after 17K | 10.9 | |
| 6 Dec 13:05 | ik-best-ub2048 (Mume) | ik_llama.cpp, `-ub 2048 -b 2048 --n-cpu-moe 33`, MTP 1 | x16 | crashed on 17K, out of card memory | not run | 32.1 (code 36.3) | 11.3 | |
| 6 Dec 13:03 | ik-best (Mume) | ik_llama.cpp, `-ub 4096 -b 4096 --n-cpu-moe 33`, MTP 1 | x16 | out of card memory at start | | | | |
| 6 Dec 13:02 | ik-ref (Mume) | ik_llama.cpp, `-ub 4096 -b 4096`, all experts on the processor | x16 | 950 | not run | 28.8 (27.5 after 17K) | 8.5 | |
| 6 Dec 12:33 | b13024-ref (Mume) | llama.cpp b13024, `-ub 4096 -b 4096`, all experts on the processor | x16 | 861 | not run | 31.8 (code 31.6) | 6.5 | |
| 6 Dec 12:31 | b13024-best (Mume) | llama.cpp b13024, best setting (MTP 1, `--n-cpu-moe 33`) | x16 | 932 | 952 | 38.1 (code 44.8) | 11.3 | |
| 6 Dec 12:23 | ctx262k-ub1024-kvq8 (Mume) | `-c 262144 -ub 1024 -b 1024 -fa on -ctk q8_0 -ctv q8_0`, all experts on the processor | x16 | 365 (on a 184K prompt) | not run | 15.9 (after the 184K prompt) | 9.7 | |
| 6 Dec 12:11 | ctx262k-ub1024 (Mume) | `-c 262144 -ub 1024 -b 1024`, all experts on the processor | x16 | out of card memory at start | | | | |
| 6 Dec 12:11 | ctx128k-ub2048 (Mume) | `-c 131072 -ub 2048 -b 2048`, all experts on the processor | x16 | 596 (91K prompt: 604) | not run | 30.6 after 17K, 29.4 after 91K | 9.5 | |
| 6 Dec 12:06 | ctx128k-cpumoe (Mume) | `-c 131072 -ub 4096 -b 4096`, all experts on the processor | x16 | crashed on 17K, out of card memory | | | | |
| 6 Dec 12:03 | ctx128k (Mume) | best setting (MTP 1, `--n-cpu-moe 33`) with `-c 131072` | x16 | out of card memory at start (4.68 GB compute buffer) | | | | |
| 6 Dec 12:00 | mtp2-ncmoe33 (Mume) | `--n-cpu-moe 33`, MTP 2 drafts | x16 | 890 | 964 | 33.3 (code 44.6) | 11.3 | |
| 6 Dec 11:57 | mtp1-ncmoe33 (Mume), new best | `--n-cpu-moe 33`, MTP 1 draft | x16 | 875 | 958 | 37.7 (code 43.6) | 11.3 | |
| 6 Dec 11:55 | mtp1-ncmoe32 (Mume) | `--n-cpu-moe 32`, MTP 1 draft | x16 | crashed on 4K, out of card memory | | 37.9 (code 43.7) | 11.5 | |
| 6 Dec 11:53 | mtp1 (Mume) | `--n-cpu-moe 31`, MTP 1 draft | x16 | crashed on first prompt | | | 11.9 | |
| 6 Dec 11:48 | tb20 (Mume) | `--n-cpu-moe 31 -t 10 -tb 20` | x16 | 973 | not run | 36.7 | 11.4 | |
| 6 Dec 11:47 | t8 (Mume) | `--n-cpu-moe 31 -t 8` | x16 | not run | not run | 31.0 (code 31.5) | 11.1 | |
| 6 Dec 11:42 | moecache4096-share1 (Mume) | `-ub 4096 -b 4096 --moe-cache-mib 4096 --moe-cache-cpu-share 1` | x16 | not run | not run | 30.0 (code 29.4) | 10.2 | |
| 6 Dec 11:41 | moecache4096 (Mume) | `-ub 4096 -b 4096 --moe-cache-mib 4096` | x16 | 967 | 837 | 40.2, again 40.7 (code 27.3, again 27.2) | 10.5 | |
| 6 Dec 11:37 | moecache2048 (Mume) | `-ub 4096 -b 4096 --moe-cache-mib 2048` | x16 | not run | not run | 28.0 (code 20.5) | 8.2 | |
| 6 Dec 11:33 | kvq8-ncmoe30 (Mume) | `-ub 4096 -b 4096 --n-cpu-moe 30 -fa on -ctk q8_0 -ctv q8_0` | x16 | crashed, out of card memory | | 34.2 | 11.6 | |
| 6 Dec 11:32 | kvq8-ncmoe31 (Mume) | `-ub 4096 -b 4096 --n-cpu-moe 31 -fa on -ctk q8_0 -ctv q8_0` | x16 | 978 | 986 | 36.0 | 11.1 | |
| 6 Dec 11:24 | ncmoe31 (Mume) | `-ub 4096 -b 4096 --n-cpu-moe 31` | x16 | 1,009 | 1,020 | 36.2 | 11.4 | |
| 6 Dec 11:19 | ncmoe30 (Mume) | `-ub 4096 -b 4096 --n-cpu-moe 30` | x16 | out of card memory at start | | | | |
| 6 Dec 11:19 | ncmoe32 (Mume) | `-ub 4096 -b 4096 --n-cpu-moe 32` | x16 | 984 | 996 | 35.4 | 10.9 | |
| 6 Dec 11:06 | ref-ub4096-x16 (Mume) | `-ub 4096 -b 4096`, prompts through Mume | x16 | 861 | 870 | 31.2 | 6.5 | |
| 6 Dec 10:52 | ub4096-x16 | `-ub 4096 -b 4096` | x16 | 864 | 883 | 29.1 | 6.7 | 74 |
| 6 Dec 10:51 | baseline-x16 | serve-mume.sh as it is | x16 | 224 | 229 | 31.3 | 5.4 | 63 |
| 6 Dec 10:09 | ub4096 | `-ub 4096 -b 4096` | x4 | 444 | 484 | 24.7 | 6.7 | 62 |
| 6 Dec 10:07 | ub2048 | `-ub 2048` | x4 | 282 | 296 | 24.3 | 5.8 | 58 |
| 6 Dec 09:55 | baseline-cpu-moe | serve-mume.sh as it is | x4 | 95 | 100 | 25.2 | 5.3 | |

Test 1: a 4096 reading batch reads the 17K prompt 4.7 times faster (186.5 s to 44.7 s); writing speed does not change.

Test 12 (x16 slot, gen 3 16x under load, box restarted): the 4096 batch reads the 17K prompt in 24.8 s (864 t/s), twice its x4 speed and 7.5 times the first baseline; the plain baseline reads 2.4 times faster. Writing rose from 25 to about 31 t/s, but the restart happened at the same time, so the two cannot be told apart for writing. Processor energy was not logged: the restart reset the RAPL counter's permission.

From here on, tests run on screen: `serve-test.sh <label> <flags>` on the i9 in a visible Terminal tab (prints the full command, saves `serve-ui-<label>.log`, power to `power/ui-<label>.csv`), and the four prompts (`prompt-long-4k.txt`, `prompt-long-17k.txt`, plus the story and code prompts in `quick.py`) sent through Mume's local chat with Stats for nerds on. Mume settings for Qwen4: thinking off, temperature 0. The reference run through Mume matches the script: 17K read at 861 t/s (server log 859), first token 20.1 s; 4K at 870 (869); writing 30.4 to 31.7.

Test 2 so far (through Mume, 4096 batch): `--n-cpu-moe 31` (9 expert layers on the card) is the most that fits, 11.4 of 12 GB. Writing 36.2 story, 36.5 code, 36.3 after the long prompts; 17K read at 1,009 t/s (server 1,006), first token 17.1 s. About 0.55 GB of card memory per layer. 30 ran out of card memory at start (`serve-ui-ncmoe30.log`). `serve-test.sh` drops `--cpu-moe` when `--n-cpu-moe` is given.

Test 5 (8-bit KV cache, flash attention on; it was already on by default): frees about 300 MB and slows writing once the chat is long. At 31: story 36.0, code 36.3, but writing after the 4K prompt falls from 36.3 to 31.5 and after 17K from 36.3 to 29.0. With it, 30 starts (11.6 GB), writes the story at 34.2, then crashes out of card memory on the 17K prompt. Keep the 16-bit cache; `--n-cpu-moe 31` with the 4096 batch stays best.

Test 3 (expert cache, all experts otherwise on the processor, 4096 batch): depends on the text. 4096 MB cache: story 40.2 and 40.7 (fastest of any setting), code 27.3 and 27.2 (slower than no cache, 31.7); after 4K 31.2, after 17K 33.6; reads 837 (4K) and 967 (17K). 2048 MB: story 28.0, code 20.5, card 72 to 77% busy copying experts. `--moe-cache-cpu-share 1`: story 30.0, code 29.4. 6144 does not fit with the 4096 batch; no cache fits beside setting 31. Setting 31 stays best all-round.

All Mume rows use `-ub 4096 -b 4096`. MTP rows add `--spec-type draft-mtp --spec-draft-n-max N --spec-draft-n-ubatch 512 --cpu-moe-draft`. Row times are when each run's server log was last written (earlier versions of this table had estimated times).

Test 6 (MTP): 1 draft at `--n-cpu-moe 33` is the new best: story 37.7, code 43.6, after 4K 39.6, after 17K 38.7 (setting 31: 36.2, 36.5, 36.3, 36.3); reading 958 (4K) and 875 (17K). Accepted drafts: about 78% long prompts, 65% story, 92% code. 2 drafts: code 44.6, story 33.3 (40% accepted). MTP needs about 1.1 GB headroom: at 31 it crashed on the first prompt, at 32 on the 4K prompt. `serve-test.sh` was fixed to remove only the exact `--cpu-moe` flag (it had clipped `--cpu-moe-draft`).

Test 4 (threads, on setting 31): default 10 threads is best. `-t 8`: 31.0 story, 31.5 code. `-tb 20`: 36.7 story, 17K read 973 (default 1,009).

Test 8 (context): the 4096 batch's compute buffer grows with context (about 1.2 GB at 32K, 4.68 GB at 128K), so long context costs the experts on the card and the big batch. 128K runs with a 2048 batch and every expert on the processor (9.5 GB): reads 17K at 596 t/s and a 91K prompt at 604; writing 30.6 after 17K and 29.4 after 91K, so depth barely slows it. 262K needs a 1024 batch and the 8-bit KV cache (the 16-bit cache ran out of card memory at start): 9.7 GB, read a 184,362-token prompt of our notes at 365 t/s (8 min 25 s), then wrote a correct three-line summary at 15.9 t/s. Mume showed 184,614 of 262,144 context used. For everyday use 32K with the best setting stays the choice; 128K is there when a long document needs it.

Test 9 (llama.cpp b13024, released after b12977): about the same speed. Best setting: story 38.1, code 44.8, 40.7 after 4K, 39.6 after 17K, reads 952 (4K) and 932 (17K); on b12977 37.7, 43.6, 39.6, 38.7, 958 and 875. Drafts accepted 63% story, 92% code, 77% long prompts, as before. The reference setting reads 17K at 861 t/s on both builds and writes 31.8 against 31.2. Gains of 1 to 3% on writing are within run-to-run spread; the 17K read on the best setting rose 6.5%. `serve-test.sh` now takes `BUILD=b13024` to pick the release.

Test 11 (ik_llama.cpp, built from source on the box at commit d6960b3 with CUDA 12.4 and gcc-13; it has Qwen4 and its MTP head): slower than llama.cpp here. With every expert on the processor it reads 17K faster (950 against 861 t/s) but writes slower (story 28.8 against 31.8, 27.5 against 31.0 after 17K). Its 4096 batch takes 3.9 GB of card memory as work space (llama.cpp about 1.2 GB), so the best setting does not start; with a 2048 batch at 33 it writes the story at 32.1 and code at 36.3 (llama.cpp 38.1 and 44.8), then runs out of card memory on 17K; at 34 it reads 17K at 658 and writes 31.7 after it. `-rtr` (repacking the processor's experts) slows everything: reading 341, writing 27.5. MTP accepts drafts at the same rates as llama.cpp (64% story, 92% code, 79% long). `serve-test.sh` runs it with `BUILD=ik`.

Test 10 (Strata 0.2.28): about twice llama.cpp's best on writing and on reading a long prompt. `strata launch --model-path <folder with the two GGUF files> --family qwen4-35b-a3b --model ud-q4_k_xl --data-dir <a folder with 27 GB free> --context 32k --vision off --thinking off --tune skip --listen <box> --port 8001 --no-api-key`; it downloaded its own Qwen4 engine and wrote 27 GB of prepared files from our GGUF (the first try failed: the default folder's disk had 12 GB free). Through Mume: story 74.5 t/s, code 73.5, 69.1 after 4K, 73 after 17K (llama.cpp best: 38.1, 44.8, 40.7, 39.6). It read the 17K prompt in 9.4 s, 1,831 t/s with nothing reused (engine log: "0 reused + 17210 read"), against 932. The 4K prompt, the first long one after start, read at only 347 t/s while its prompt kernels warmed up. 11.3 GB on the card; the card ran at 99% and 164 W while writing. Its drafting is suffix lookup (46% of drafts accepted on the story), not the MTP head. Two differences: it named the model `qwen4-35b-a3b-ud-q4_k_xl` and Mume still talked to it, and it thought before answering (777 thinking tokens on the story) although Mume asks for thinking off and it was started with `--thinking off`. The 17K answer was a correct three-line summary. Strata warns that without an API key anyone who can reach the port can also use its file tools.
