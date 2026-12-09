#!/usr/bin/env python3
"""Seconds, card and processor energy for power logs (files in ~/qwen4-bench/power).
  energy.py <name> [<name> ...]            the whole log
  energy.py <name> <start unix> <end unix>  only the rows between two times (an agent run's start file and last log write)"""
import csv, os, sys
WRAP = int(open("/sys/class/powercap/intel-rapl:0/max_energy_range_uj").read())
a = sys.argv[1:]
window = (int(a[1]), int(a[2])) if len(a) == 3 and a[1].isdigit() and a[2].isdigit() else None
for name in (a[:1] if window else a):
    rows = [r for r in csv.DictReader(open(os.path.expanduser(f"~/qwen4-bench/power/{name}.csv"))) if r["card_w"]]
    if window:
        rows = [r for r in rows if window[0] <= int(r["t"]) <= window[1]]
    card = sum(float(r["card_w"]) for r in rows) / 3600
    cpu = sum((int(y["cpu_uj"]) - int(x["cpu_uj"])) % WRAP for x, y in zip(rows, rows[1:])) / 3.6e9
    peak = max(float(r["card_w"]) for r in rows)
    span = int(rows[-1]["t"]) - int(rows[0]["t"])
    print(f"{name}: {span} s, card {card:.2f} Wh (average {card * 3600 / len(rows):.0f} W, peak {peak:.0f} W), "
          f"processor {cpu:.2f} Wh (average {cpu * 3600 / max(span, 1):.0f} W), together {card + cpu:.2f} Wh")
