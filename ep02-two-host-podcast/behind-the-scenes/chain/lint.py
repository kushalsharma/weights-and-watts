#!/usr/bin/env python3
"""Deterministic checks on an episode.json. No model is involved.

    python3 chain/lint.py episodes/<slug>/episode.json

Writes lint.json next to the episode and exits non-zero if any check fails.
The rules come from SCHEMA.md plus the limits listed in chain/README.md.
"""

import argparse
import re
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (CHAIN_DIR, SOUNDS, ANY_BRACKET_RE, anchor_span, bc_key, count_words,  # noqa: E402
                    norm_plain, read_json, write_json)

SHORT_WORDS = 8          # a "short" main turn has fewer words than this
MIN_SHORT_SHARE = 0.15   # at least this share of main turns must be short
MAX_TURN_WORDS = 90      # no main turn longer than this
BUDGET_TOLERANCE = 0.10  # words within this share of the budget
MAX_BC_PER_MINUTE = 4.0
MAX_BC_SHARE = 0.40      # one wording may not be more than this share of all backchannels
MIN_BC_FOR_SHARE = 5     # the share rule needs at least this many backchannels to mean anything

SYMBOLS = set("%$€£¥&+=@#/\\<>~^*_|{}()°×÷→←‡†§±µ")
CAPS_RE = re.compile(r"(?<![A-Za-z])[A-Z]{2,}(?![a-z])")
LABEL_RE = re.compile(r"^\s*(?:[AB]|Host|Speaker)\s*\d*\s*:|\b(?:Host|Speaker)\s+(?:A|B|One|Two|1|2)\b")


def load_banned(path=None):
    path = Path(path) if path else CHAIN_DIR / "banned-phrases.txt"
    rules = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        after_first = line.lower().startswith("@after-first:")
        if after_first:
            line = line.split(":", 1)[1].strip()
        phrase = norm_plain(line)
        prefix = phrase.endswith("*")
        if prefix:
            phrase = phrase[:-1]
        pattern = r"(?<![a-z0-9])" + re.escape(phrase) + ("" if prefix else r"(?![a-z0-9])")
        rules.append({"phrase": line, "after_first": after_first, "re": re.compile(pattern)})
    return rules


def banned_hits(text, segment_is_first, rules):
    plain = norm_plain(text)
    return [r["phrase"] for r in rules
            if not (r["after_first"] and segment_is_first) and r["re"].search(plain)]


class Report:
    def __init__(self):
        self.checks = []

    def add(self, check_id, what, failures, detail=None):
        self.checks.append({"id": check_id, "what": what, "pass": not failures,
                            "detail": detail, "failures": failures})


def fail(message, segment=None, turn=None):
    return {"segment": segment, "turn": turn, "message": message}


def lint_episode(ep, banned_path=None):
    """Return the full report as a dict. report["pass"] is the verdict."""
    rep = Report()
    rules = load_banned(banned_path)

    # ---- top level ----
    f = []
    if not isinstance(ep, dict):
        return {"pass": False, "checks": [{"id": "schema.top", "pass": False, "what": "top-level fields",
                                           "detail": None, "failures": [fail("episode is not a JSON object")]}],
                "stats": {}, "notes": []}
    for key, kind in (("title", str), ("source", str), ("minutes", (int, float)),
                      ("wordsPerMinute", (int, float)), ("hosts", dict), ("segments", list), ("turns", list)):
        if key not in ep:
            f.append(fail(f"missing field '{key}'"))
        elif not isinstance(ep[key], kind) or isinstance(ep[key], bool):
            f.append(fail(f"field '{key}' has the wrong type"))
    hosts = ep.get("hosts") if isinstance(ep.get("hosts"), dict) else {}
    if set(hosts) != {"A", "B"}:
        f.append(fail("hosts must be exactly A and B"))
    for h in ("A", "B"):
        for key in ("role", "angle"):
            v = hosts.get(h, {}).get(key) if isinstance(hosts.get(h), dict) else None
            if not isinstance(v, str) or not v.strip():
                f.append(fail(f"hosts.{h}.{key} must be a non-empty string"))
    if isinstance(ep.get("segments"), list) and not ep["segments"]:
        f.append(fail("segments is empty"))
    if isinstance(ep.get("turns"), list) and not ep["turns"]:
        f.append(fail("turns is empty"))
    rep.add("schema.top", "top-level fields and hosts", f)
    if f:
        return {"pass": False, "checks": rep.checks, "stats": {}, "notes": ["Stopped after the top-level check."]}

    minutes, wpm = float(ep["minutes"]), float(ep["wordsPerMinute"])
    segments, turns = ep["segments"], ep["turns"]

    # ---- segments ----
    f, seg_ids = [], []
    for i, s in enumerate(segments):
        if not isinstance(s, dict):
            f.append(fail(f"segment entry {i + 1} is not an object"))
            continue
        sid = s.get("id")
        if not isinstance(sid, int) or isinstance(sid, bool):
            f.append(fail(f"segment entry {i + 1}: id must be a whole number"))
            continue
        if sid in seg_ids:
            f.append(fail("duplicate segment id", sid))
        seg_ids.append(sid)
        for key in ("title", "goal"):
            if not isinstance(s.get(key), str) or not s[key].strip():
                f.append(fail(f"'{key}' must be a non-empty string", sid))
        m, w = s.get("minutes"), s.get("words")
        if not isinstance(m, (int, float)) or isinstance(m, bool) or m <= 0:
            f.append(fail("'minutes' must be a positive number", sid))
        elif not isinstance(w, int) or isinstance(w, bool) or abs(w - m * wpm) > 0.5 + 1e-6:
            f.append(fail(f"'words' is {w}, but minutes x wordsPerMinute is {m * wpm:.1f}", sid))
    total_seg_minutes = sum(s.get("minutes", 0) for s in segments
                            if isinstance(s, dict) and isinstance(s.get("minutes"), (int, float)))
    if abs(total_seg_minutes - minutes) > 0.1:
        f.append(fail(f"segment minutes add up to {total_seg_minutes:g}, episode minutes is {minutes:g}"))
    rep.add("schema.segments", "segment ids, minutes and word budgets", f)
    seg_set = set(seg_ids)
    first_seg = seg_ids[0] if seg_ids else None
    seg_order = {sid: i for i, sid in enumerate(seg_ids)}

    # ---- turn fields ----
    f, ok_turns = [], []
    last_order = -1
    for i, t in enumerate(turns):
        if not isinstance(t, dict):
            f.append(fail(f"turn entry {i + 1} is not an object"))
            continue
        n = t.get("n")
        if n != i + 1:
            f.append(fail(f"'n' is {n!r}, expected {i + 1} (count from 1, no gaps)", t.get("segment"), n))
        good = True
        if t.get("segment") not in seg_set:
            f.append(fail("'segment' is not the id of a segment", t.get("segment"), n))
            good = False
        else:
            order = seg_order[t["segment"]]
            if order < last_order:
                f.append(fail("turns go back to an earlier segment", t["segment"], n))
            last_order = max(last_order, order)
        if t.get("speaker") not in ("A", "B"):
            f.append(fail("'speaker' must be \"A\" or \"B\"", t.get("segment"), n))
            good = False
        if not isinstance(t.get("text"), str) or not t["text"].strip():
            f.append(fail("'text' must be a non-empty string", t.get("segment"), n))
            good = False
        elif count_words(t["text"]) == 0:
            f.append(fail("the turn has no spoken words", t.get("segment"), n))
        if not isinstance(t.get("backchannel"), bool):
            f.append(fail("'backchannel' must be true or false", t.get("segment"), n))
            good = False
        elif not t["backchannel"] and t.get("anchor") is not None:
            f.append(fail("a main turn must have anchor null", t.get("segment"), n))
        if good:
            ok_turns.append(t)
    for sid in seg_ids:
        if not any(t["segment"] == sid and not t["backchannel"] for t in ok_turns):
            f.append(fail("segment has no main turns", sid))
    rep.add("schema.turns", "turn numbering, segments, speakers and field types", f)

    mains = [t for t in ok_turns if not t["backchannel"]]
    bcs = [t for t in ok_turns if t["backchannel"]]

    # ---- spelled for speech ----
    f = []
    for t in ok_turns:
        text = ANY_BRACKET_RE.sub(" ", t["text"])
        digits = sorted(set(re.findall(r"\d+(?:[.,:]\d+)*", text)))
        if digits:
            f.append(fail(f"digits must be written out as said: {', '.join(digits[:4])}", t["segment"], t["n"]))
        syms = sorted({c for c in text if c in SYMBOLS})
        if syms:
            f.append(fail(f"symbols must be written out or removed: {' '.join(syms)}", t["segment"], t["n"]))
        caps = sorted(set(CAPS_RE.findall(text)))
        if caps:
            f.append(fail("all-capital words: write initials with spaces (\"G P U\") and "
                          f"said-as-a-word acronyms as words: {', '.join(caps[:4])}", t["segment"], t["n"]))
    rep.add("schema.spelling", "numbers, initials and symbols written as spoken", f)

    # ---- bracket sounds ----
    f = []
    for t in ok_turns:
        wrong = [b for b in ANY_BRACKET_RE.findall(t["text"]) if b not in SOUNDS]
        rest = ANY_BRACKET_RE.sub("", t["text"])
        if wrong:
            f.append(fail(f"only [laugh], [sigh] and [pause] are allowed in brackets: {' '.join(wrong[:3])}",
                          t["segment"], t["n"]))
        elif "[" in rest or "]" in rest:
            f.append(fail("stray square bracket", t["segment"], t["n"]))
    rep.add("schema.brackets", "bracket sounds from the allowed list only", f)

    # ---- hosts unnamed (what code can see: speaker labels leaking into the text) ----
    f = [fail("a speaker label appears inside the text", t["segment"], t["n"])
         for t in ok_turns if LABEL_RE.search(t["text"])]
    rep.add("schema.labels", "no speaker labels inside the spoken text", f)

    # ---- backchannel placement, anchors ----
    f, fa = [], []
    prev = None
    for t in ok_turns:
        if t["backchannel"]:
            w = count_words(t["text"])
            if w > 4:
                f.append(fail(f"a backchannel is at most four words, this has {w}", t["segment"], t["n"]))
            if prev is None or prev["backchannel"]:
                f.append(fail("a backchannel must come directly after a main turn", t["segment"], t["n"]))
            else:
                if prev["speaker"] == t["speaker"]:
                    f.append(fail("a backchannel is spoken by the other host, not the one it reacts to",
                                  t["segment"], t["n"]))
                if prev["segment"] != t["segment"]:
                    f.append(fail("a backchannel must be in the same segment as the turn it reacts to",
                                  t["segment"], t["n"]))
                anchor = t.get("anchor")
                if not isinstance(anchor, str) or not anchor.strip():
                    fa.append(fail("a backchannel needs an anchor word", t["segment"], t["n"]))
                elif len(anchor.split()) != 1:
                    fa.append(fail(f"the anchor must be one word, got \"{anchor}\"", t["segment"], t["n"]))
                elif anchor_span(prev["text"], anchor) is None:
                    fa.append(fail(f"anchor \"{anchor}\" is not a word in turn {prev['n']}", t["segment"], t["n"]))
        prev = t
    rep.add("schema.backchannels", "backchannels short, after a main turn, by the other host", f)
    rep.add("anchors", "every anchor is one word present in the turn it reacts to", fa)

    # ---- alternation ----
    f = []
    prev_main, bc_between = None, False
    for t in ok_turns:
        if t["backchannel"]:
            bc_between = True
            continue
        if prev_main and prev_main["speaker"] == t["speaker"] and not bc_between:
            f.append(fail(f"host {t['speaker']} takes two main turns in a row (turns {prev_main['n']} and "
                          f"{t['n']}) with no backchannel between", t["segment"], t["n"]))
        prev_main, bc_between = t, False
    rep.add("schema.alternation", "main turns alternate, except across a backchannel", f)

    # ---- banned phrases ----
    f = []
    for t in ok_turns:
        for phrase in banned_hits(t["text"], t["segment"] == first_seg, rules):
            f.append(fail(f"banned phrase \"{phrase}\"", t["segment"], t["n"]))
    rep.add("banned_phrases", "no banned phrases (chain/banned-phrases.txt)", f)

    # ---- spread of main-turn lengths ----
    f = []
    lengths = [(count_words(t["text"]), t) for t in mains]
    stats = {}
    if lengths:
        counts = [n for n, _ in lengths]
        short_share = sum(1 for n in counts if n < SHORT_WORDS) / len(counts)
        longest, longest_turn = max(lengths, key=lambda x: x[0])
        stats["main_turns"] = len(counts)
        stats["share_under_8_words"] = round(short_share, 3)
        stats["longest_turn_words"] = longest
        stats["longest_turn_n"] = longest_turn["n"]
        stats["median_turn_words"] = statistics.median(counts)
        stats["share_over_40_words"] = round(sum(1 for n in counts if n > 40) / len(counts), 3)
        if longest > MAX_TURN_WORDS:
            for n, t in lengths:
                if n > MAX_TURN_WORDS:
                    f.append(fail(f"main turn of {n} words (limit {MAX_TURN_WORDS})", t["segment"], t["n"]))
        if short_share < MIN_SHORT_SHARE:
            f.append(fail(f"only {short_share:.0%} of main turns are under {SHORT_WORDS} words "
                          f"(need at least {MIN_SHORT_SHARE:.0%})"))
    rep.add("turn_lengths", "main turns vary in length",
            f, detail=f"{stats.get('share_under_8_words', 0):.0%} under {SHORT_WORDS} words; "
                      f"longest {stats.get('longest_turn_words', 0)} words (turn {stats.get('longest_turn_n')})")

    # ---- word budget ----
    f, per_seg = [], []
    for s in segments:
        if not isinstance(s, dict) or s.get("id") not in seg_set or not isinstance(s.get("words"), int):
            continue
        actual = sum(count_words(t["text"]) for t in mains if t["segment"] == s["id"])
        off = (actual - s["words"]) / s["words"] if s["words"] else 0
        per_seg.append({"segment": s["id"], "budget": s["words"], "words": actual, "off": round(off, 3)})
        if abs(off) > BUDGET_TOLERANCE:
            f.append(fail(f"{actual} words against a budget of {s['words']} ({off:+.0%})", s["id"]))
    total_budget = round(minutes * wpm)
    total = sum(count_words(t["text"]) for t in mains)
    total_off = (total - total_budget) / total_budget if total_budget else 0
    if abs(total_off) > BUDGET_TOLERANCE:
        f.append(fail(f"{total} words in all against a budget of {total_budget} ({total_off:+.0%})"))
    stats["words"] = total
    stats["word_budget"] = total_budget
    stats["words_off"] = round(total_off, 3)
    stats["estimated_minutes"] = round(total / wpm, 2) if wpm else None
    stats["segments"] = per_seg
    rep.add("budget", "main-turn words within 10% of each segment's budget and of the total",
            f, detail=f"{total} of {total_budget} words ({total_off:+.1%})")

    # ---- backchannel rate ----
    f = []
    rate = len(bcs) / minutes if minutes else 0
    stats["backchannels"] = len(bcs)
    stats["backchannels_per_minute"] = round(rate, 2)
    if rate > MAX_BC_PER_MINUTE:
        f.append(fail(f"{len(bcs)} backchannels in {minutes:g} minutes is {rate:.1f} a minute "
                      f"(limit {MAX_BC_PER_MINUTE:g})"))
    for s in segments:
        if not isinstance(s, dict) or s.get("id") not in seg_set or not isinstance(s.get("minutes"), (int, float)):
            continue
        n = sum(1 for t in bcs if t["segment"] == s["id"])
        if s["minutes"] > 0 and n / s["minutes"] > MAX_BC_PER_MINUTE:
            f.append(fail(f"{n} backchannels in {s['minutes']:g} minutes is {n / s['minutes']:.1f} a minute "
                          f"(limit {MAX_BC_PER_MINUTE:g})", s["id"]))
    rep.add("backchannel_rate", "at most 4 backchannels a minute, overall and in each segment",
            f, detail=f"{len(bcs)} backchannels, {rate:.1f} a minute")

    # ---- backchannel variety ----
    f = []
    wording = {}
    for t in bcs:
        wording[bc_key(t["text"])] = wording.get(bc_key(t["text"]), 0) + 1
    top = sorted(wording.items(), key=lambda kv: -kv[1])
    stats["backchannel_wordings"] = dict(top)
    detail = "no backchannels"
    if top:
        share = top[0][1] / len(bcs)
        detail = f"most common \"{top[0][0]}\": {top[0][1]} of {len(bcs)} ({share:.0%})"
        if len(bcs) >= MIN_BC_FOR_SHARE and share > MAX_BC_SHARE:
            f.append(fail(f"\"{top[0][0]}\" is {share:.0%} of all backchannels (limit {MAX_BC_SHARE:.0%})"))
        elif len(bcs) < MIN_BC_FOR_SHARE:
            detail += f"; rule not applied below {MIN_BC_FOR_SHARE} backchannels"
    rep.add("backchannel_variety", "no single backchannel wording above 40% of them", f, detail=detail)

    # ---- notes: reported, never failing ----
    notes = []
    first_text = norm_plain(" ".join(t["text"] for t in mains if t["segment"] == first_seg))
    if "welcome to the deep dive" not in first_text:
        notes.append("The first segment does not say \"welcome to the deep dive\".")
    prev = None
    for t in ok_turns:
        if t["backchannel"] and prev and not prev["backchannel"] and isinstance(t.get("anchor"), str):
            plain = norm_plain(prev["text"])
            hits = len(re.findall(r"(?<![a-z0-9])" + re.escape(norm_plain(t["anchor"])) + r"(?![a-z0-9])", plain))
            if hits > 1:
                notes.append(f"Turn {t['n']}: anchor \"{t['anchor']}\" appears {hits} times in turn {prev['n']}; "
                             "the first one is used.")
        prev = t

    return {"pass": all(c["pass"] for c in rep.checks), "checks": rep.checks, "stats": stats, "notes": notes}


def summarise(report):
    lines = []
    for c in report["checks"]:
        mark = "ok  " if c["pass"] else "FAIL"
        lines.append(f"  {mark} {c['id']}: {c['what']}" + (f" [{c['detail']}]" if c.get("detail") else ""))
        for fl in c["failures"][:8]:
            where = "".join([f" segment {fl['segment']}" if fl.get("segment") is not None else "",
                             f" turn {fl['turn']}" if fl.get("turn") is not None else ""]).strip()
            lines.append(f"         - {where + ': ' if where else ''}{fl['message']}")
        if len(c["failures"]) > 8:
            lines.append(f"         - and {len(c['failures']) - 8} more (see lint.json)")
    for n in report.get("notes", []):
        lines.append(f"  note {n}")
    return "\n".join(lines)


def main():
    ap = argparse.ArgumentParser(description="Deterministic lint for an episode.json.")
    ap.add_argument("episode")
    ap.add_argument("--banned", help="phrase list (default: chain/banned-phrases.txt)")
    ap.add_argument("--out", help="where to write the report (default: lint.json beside the episode)")
    args = ap.parse_args()
    path = Path(args.episode)
    try:
        ep = read_json(path)
    except (OSError, ValueError) as e:
        print(f"lint: cannot read {path}: {e}", file=sys.stderr)
        return 2
    report = lint_episode(ep, args.banned)
    report = {"episode": path.name, **report}
    out = Path(args.out) if args.out else path.with_name("lint.json")
    write_json(out, report)
    print(f"lint: {'PASS' if report['pass'] else 'FAIL'}  ({out})")
    print(summarise(report))
    return 0 if report["pass"] else 1


if __name__ == "__main__":
    sys.exit(main())
