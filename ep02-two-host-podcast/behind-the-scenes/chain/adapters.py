#!/usr/bin/env python3
"""Render an episode.json into the formats the voice stages read.

    python3 chain/adapters.py episodes/<slug>/episode.json

Writes, next to the episode:
  script.txt     the old line format ("A: ..." / "B: ..."), one main turn per
                 line, bracket sounds removed, backchannels dropped
  gemini-1.txt   Gemini two-speaker markup, first request
  gemini-2.txt   Gemini two-speaker markup, second request
"""

import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import anchor_span, count_words, read_json, strip_sounds  # noqa: E402

GEMINI_CAP_MINUTES = 10.9   # one request's output limit, from the research report
GEMINI_TAGS = {"[laugh]": "<laugh>", "[sigh]": "<sigh>", "[pause]": "<short pause>"}
SPEAKER = {"A": "Speaker 1", "B": "Speaker 2"}
NUMBER_WORDS = {5: "five", 10: "ten", 15: "fifteen", 20: "twenty", 25: "twenty-five", 30: "thirty",
                45: "forty-five", 60: "sixty"}


def to_line_script(ep):
    minutes = ep["minutes"]
    spoken = NUMBER_WORDS.get(int(minutes), f"{minutes:g}") if float(minutes).is_integer() else f"{minutes:g}"
    lines = [f"# {ep['title']}. A two-voice walk-through, about {spoken} minutes.",
             "# A and B are the two hosts. One line per turn.", ""]
    for t in ep["turns"]:
        if t["backchannel"]:
            continue
        text = strip_sounds(t["text"])
        if text:
            lines.append(f"{t['speaker']}: {text}")
    return "\n".join(lines) + "\n"


def gemini_tags(text):
    for sound, tag in GEMINI_TAGS.items():
        text = text.replace(sound, tag)
    return text


def fold_backchannel(main_text, anchor, bc_text):
    """Put the listener's reaction between pipes right after the anchor word
    (and any punctuation stuck to it). If the anchor is missing, put it at the end."""
    inside = gemini_tags(bc_text).strip()
    inside = re.sub(r"\.$", "", inside)
    span = anchor_span(main_text, anchor)
    if span is None:
        return f"{main_text} |{inside}|"
    end = span[1]
    while end < len(main_text) and main_text[end] in ".,;:!?—–-'\"’”":
        end += 1
    head, tail = main_text[:end].rstrip(), main_text[end:].lstrip()
    return f"{head} |{inside}|" + (f" {tail}" if tail else "")


def gemini_lines(turns):
    """Main turns with backchannels folded in. A host who carries on after a
    backchannel stays on the same line, so the reaction sits inside their speech."""
    lines = []   # [speaker, text]
    last_main_text = None
    after_bc = False
    for t in turns:
        if t["backchannel"]:
            if lines and last_main_text is not None:
                folded = fold_backchannel(last_main_text, t.get("anchor"), t["text"])
                lines[-1][1] = lines[-1][1][:len(lines[-1][1]) - len(last_main_text)] + folded
                last_main_text = folded
                after_bc = True
            continue
        text = t["text"].strip()
        if lines and after_bc and lines[-1][0] == t["speaker"]:
            lines[-1][1] += " " + text
        else:
            lines.append([t["speaker"], text])
        last_main_text = text
        after_bc = False
    return [f"{SPEAKER[s]}: {gemini_tags(text)}" for s, text in lines]


def split_point(ep):
    """Index into segments: the boundary whose running word count is nearest half."""
    seg_ids = [s["id"] for s in ep["segments"]]
    words = {sid: 0 for sid in seg_ids}
    for t in ep["turns"]:
        if not t["backchannel"]:
            words[t["segment"]] += count_words(t["text"])
    total = sum(words.values())
    best, best_gap, running = 1, None, 0
    for i, sid in enumerate(seg_ids[:-1], start=1):
        running += words[sid]
        gap = abs(running - total / 2)
        if best_gap is None or gap < best_gap:
            best, best_gap = i, gap
    return best, words


def to_gemini(ep):
    """Return (part1_text, part2_text, info)."""
    cut, words = split_point(ep)
    seg_ids = [s["id"] for s in ep["segments"]]
    first, second = set(seg_ids[:cut]), set(seg_ids[cut:])
    parts, info = [], {"split_after_segment": seg_ids[cut - 1], "parts": []}
    for ids in (first, second):
        turns = [t for t in ep["turns"] if t["segment"] in ids]
        parts.append("\n".join(gemini_lines(turns)) + "\n")
        w = sum(words[i] for i in ids)
        minutes = w / ep["wordsPerMinute"]
        info["parts"].append({"segments": sorted(ids), "words": w, "estimated_minutes": round(minutes, 2),
                              "over_cap": minutes > GEMINI_CAP_MINUTES})
    return parts[0], parts[1], info


def write_all(episode_path):
    episode_path = Path(episode_path)
    ep = read_json(episode_path)
    folder = episode_path.parent
    (folder / "script.txt").write_text(to_line_script(ep), encoding="utf-8")
    g1, g2, info = to_gemini(ep)
    (folder / "gemini-1.txt").write_text(g1, encoding="utf-8")
    (folder / "gemini-2.txt").write_text(g2, encoding="utf-8")
    return info


def main():
    ap = argparse.ArgumentParser(description="Write script.txt, gemini-1.txt and gemini-2.txt from an episode.json.")
    ap.add_argument("episode")
    args = ap.parse_args()
    try:
        info = write_all(args.episode)
    except (OSError, ValueError, KeyError) as e:
        print(f"adapters: {e}", file=sys.stderr)
        return 2
    folder = Path(args.episode).parent
    print(f"adapters: wrote {folder / 'script.txt'}")
    for i, p in enumerate(info["parts"], start=1):
        warn = f"  WARNING: over the {GEMINI_CAP_MINUTES}-minute cap for one request" if p["over_cap"] else ""
        print(f"adapters: wrote {folder / f'gemini-{i}.txt'}  segments {p['segments']}, {p['words']} words, "
              f"about {p['estimated_minutes']} min{warn}")
    return 1 if any(p["over_cap"] for p in info["parts"]) else 0


if __name__ == "__main__":
    sys.exit(main())
