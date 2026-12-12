# Speed and memory, 11 and 12 Dec 2026

Writing speed: 3 prompts x 700 tokens each, temperature 0 (a CSV parser in Python, how a refrigerator works, a train word problem), tokens a second averaged.

| When | Setup | tokens/s |
| --- | --- | --- |
| 11 Dec | Start: Strata Control 0.1.75.2, MTP files from before Qwen's 7 Dec update | 90.9 |
| 11 Dec | After the MTP rebuild (Control 0.1.78), two runs | 97.7, 102.7 |
| 11 Dec | Elastic VRAM on | 96.4 |
| 11 Dec | Video build, test on port 8002 | 99.7 |
| 11 Dec | Installed Strata again after the test | 101.4 |
| 11 Dec | Video build on port 8001 | 99.9 |
| 12 Dec | Video build, video read on the card | 97.8 |
| 11 Dec | Laptop: GTX 1060 6 GB, 14 GB RAM, Strata Compact | 5.8 |

Elastic VRAM, 12 Dec (POST /v1/vram):

| | Card memory in use | Expert cache | Free |
| --- | --- | --- | --- |
| Normal | 11,337 MiB | 6,224 MiB (3,125 experts) | 576 MiB |
| Shrunk as far as it goes | 6,135 MiB | 1,024 MiB (514 experts) | 5,778 MiB |
| Grown back | 11,337 MiB | 6,226 MiB | 576 MiB |
