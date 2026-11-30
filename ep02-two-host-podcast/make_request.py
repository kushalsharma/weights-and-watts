#!/usr/bin/env python3
"""Turn a two-host script into the server config, the request and the text that audio.cpp gets for one Drama 3 take,
the way every Drama 3 take of episode 2 was built. Standard library only.

  python3 make_request.py SCRIPT SETTINGS OUT [--marks none|emphasis|stress] [--joined]

SCRIPT    lines "Host A: words" or "Host B: words" ("A:" and "B:" also work); headings and blank lines are left out.
          Host A is <|speaker:0|> and the first voice clip, Host B is <|speaker:1|> and the second.
SETTINGS  one of the settings files in home-3060/settings/ or colab-l4/settings/: the server's config, the request's
          options and the two voice clips with their words.
OUT       where to write, without an ending: OUT.server.json, OUT.request.json and OUT.txt (the text as sent).
--marks   words written in capitals in the script are stress marks: sent as <emphasis>word</emphasis>, as
          <stress>word</stress>, or (none) the script's words as they are.
--joined  run the turns together with no line breaks ("one piece"). Without it, each turn is on its own line.

The model path and the voice clip paths in the settings are relative to the settings file's route folder (home-3060/ or
colab-l4/); that folder's runner makes them absolute before the server gets them.
"""
import argparse
import json
import os
import re
import sys

# A stress mark: a word of two letters or more in capitals, or several such words in a row.
CAPITALS = re.compile(r"\b[A-Z][A-Z-]+(?: [A-Z][A-Z-]+)*\b", re.ASCII)


def script_lines(script):
    """The script's lines as (who, text): "Host A: words" or "A: words"."""
    out = []
    for raw in script.split("\n"):
        m = re.match(r"^(?:Host\s+)?([AB]):\s*(.+)$", raw.strip())
        if m:
            out.append((m.group(1), m.group(2).strip()))
    return out


def marked(text, tag):
    """"which is FASCINATING" becomes "which is <emphasis>fascinating</emphasis>"; a mark that starts a sentence keeps
    its first capital."""
    def one(m):
        before = text[:m.start()].rstrip()
        starts = before == "" or re.search(r"[.!?]$", before) is not None
        lower = m.group(0).lower()
        return f"<{tag}>{lower[0].upper() + lower[1:] if starts else lower}</{tag}>"
    return CAPITALS.sub(one, text)


def build(script, settings, marks="none", joined=False):
    """The server config, the request and the text, as the episode's takes were sent."""
    lines = script_lines(script)
    if not lines:
        raise SystemExit("The script has no lines that start with Host A: or Host B:.")
    opts = settings["request"]["options"]
    if joined and opts.get("text_chunk_mode") == "endline":
        raise SystemExit("One line a piece needs each turn on its own line: leave out --joined.")
    text = ("" if joined else "\n").join(
        f"<|speaker:{0 if who == 'A' else 1}|>{t if marks == 'none' else marked(t, marks)}" for who, t in lines)
    request = {"model": settings["request"]["model"], "input": text, "seed": settings["request"]["seed"],
               "options": {"references": json.dumps(settings["references"], ensure_ascii=False, separators=(",", ":")),
                           **opts}}
    return settings["server"], request, text


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("script")
    ap.add_argument("settings")
    ap.add_argument("out")
    ap.add_argument("--marks", choices=["none", "emphasis", "stress"], default="none")
    ap.add_argument("--joined", action="store_true")
    a = ap.parse_args()
    server, request, text = build(open(a.script, encoding="utf-8").read(), json.load(open(a.settings, encoding="utf-8")),
                                  a.marks, a.joined)
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    with open(a.out + ".server.json", "w", encoding="utf-8") as f:
        f.write(json.dumps(server, ensure_ascii=False, indent=1))
    with open(a.out + ".request.json", "w", encoding="utf-8") as f:
        f.write(json.dumps(request, ensure_ascii=False, indent=1) + "\n")
    with open(a.out + ".txt", "w", encoding="utf-8") as f:
        f.write(text + "\n")
    n = len(script_lines(open(a.script, encoding="utf-8").read()))
    print(f"{a.out}.server.json, .request.json, .txt: {n} lines, {len(text)} characters", file=sys.stderr)


if __name__ == "__main__":
    main()
