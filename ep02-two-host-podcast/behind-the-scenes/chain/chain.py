#!/usr/bin/env python3
"""Multi-pass script writer for two-host walk-throughs of long documents.

    python3 chain/chain.py <source.md> --minutes 15 --out episodes/<slug> [--wpm 153]

Passes, in order: brief, outline, draft, critique, revise, spoken, ground.
Each pass saves its result in the output folder, so a stopped run carries on
where it left off. `--redo <pass>` runs that pass and everything after it again.

The result is episode.json (see SCHEMA.md), plus lint.json, grounding.json,
script.txt, gemini-1.txt and gemini-2.txt.
"""

import argparse
import math
import re
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import adapters  # noqa: E402
import lint as lintmod  # noqa: E402
import llm  # noqa: E402
from common import (ANY_BRACKET_RE, CHAIN_DIR, QUOTE_NORMALISATION, ROOT, SOUNDS, anchor_span, bc_key,  # noqa: E402
                    count_words, extract_json, format_script, format_turns, main_turns, norm_plain,
                    norm_quote, parse_dialogue, quote_in_source, read_json, segment_words, strip_sounds,
                    write_json)

PASSES = ["brief", "outline", "draft", "critique", "revise", "spoken", "ground"]
FILES = {"brief": "01-brief.json", "outline": "02-outline.json", "draft": "03-draft.json",
         "critique": "04-critique.json", "revise": "05-revised.json", "spoken": "06-spoken.json",
         "ground": "grounding.json"}
FINAL_FILES = ["episode.json", "lint.json", "script.txt", "gemini-1.txt", "gemini-2.txt", "run.json"]

CLEAN_AIM = 0.93        # the clean script aims a little under budget: the spoken pass adds fillers
FIX_TOLERANCE = 0.07    # the chain fixes a segment further than this from its target (the lint allows 0.10)
LONG_TURN = 70          # the chain asks for a fix above this many words (the lint fails above 90)
SHORT_SHARE = {"clean": 0.25, "spoken": 0.20}   # the chain's own floor (the lint fails below 0.15)
BC_CAP_PER_MINUTE = 3.0  # code drops backchannels above this in any segment (the lint fails above 4)
BC_SHARE_CAP = 0.33      # code drops repeats of one wording above this share (the lint fails above 0.40)
FIX_ROUNDS = 2
GROUND_REWRITES = 2
MIN_QUOTE_WORDS = 3

STOPWORDS = set("a an the and or but so of to in on at for with from by is are was were be been it its "
                "it's that this these those he she they we you i her his their our your as not no do does "
                "did have has had what which who how why when where if then than there here just about "
                "into out up down over all one two".split())


def fill(name, **values):
    """Fill {{placeholders}} in prompts/<name>.md. One pass, so text that is
    put in (the source, a script) is never itself scanned for placeholders."""
    template = (CHAIN_DIR / "prompts" / f"{name}.md").read_text(encoding="utf-8")

    def sub(m):
        key = m.group(1)
        if key not in values:
            raise KeyError(f"prompt {name}.md wants '{key}', which was not given")
        return str(values[key])

    return re.sub(r"\{\{(\w+)\}\}", sub, template).strip() + "\n"


def bullet(items, empty="(none)"):
    items = [str(i) for i in items if str(i).strip()]
    return "\n".join(f"- {i}" for i in items) if items else empty


class Stop(Exception):
    """The run cannot go on. `resume` says whether running it again might help."""

    def __init__(self, message, resume=True):
        super().__init__(message)
        self.resume = resume


class Chain:
    def __init__(self, source, minutes, wpm, out):
        self.source_path = Path(source)
        self.source = self.source_path.read_text(encoding="utf-8")
        self.source_norm = norm_quote(self.source)
        self.minutes = minutes
        self.wpm = wpm
        self.out = Path(out)
        self.out.mkdir(parents=True, exist_ok=True)
        try:
            self.source_rel = str(self.source_path.resolve().relative_to(ROOT))
        except ValueError:
            self.source_rel = self.source_path.name   # never an absolute path: it would name the machine's owner
        self.banned = lintmod.load_banned()
        self.brief = self.outline = None

    # ---------- plumbing ----------

    def path(self, name):
        return self.out / FILES[name]

    def say(self, text):
        print(text, flush=True)

    def ask(self, tag, prompt, parse):
        """One model call. On invalid output, one retry that says what was wrong."""
        reply = self._call(prompt, tag)
        try:
            return parse(reply)
        except ValueError as e:
            self.say(f"    {tag}: output rejected ({str(e)[:200]}); asking once more")
            again = (prompt + "\n\nYOUR PREVIOUS REPLY WAS REJECTED BY THE PROGRAM THAT READS IT\n"
                     f"Reason: {e}\nReply again in full, in the required format, with that put right.\n")
            reply = self._call(again, tag + "-retry")
            try:
                return parse(reply)
            except ValueError as e2:
                raise Stop(f"pass '{tag}' gave invalid output twice: {e2}")

    def _call(self, prompt, tag):
        try:
            return llm.call(prompt, tag, self.out)
        except llm.LLMError as e:
            self.say(f"    {tag}: {e}; waiting 30s and trying once more")
            time.sleep(30)
            try:
                return llm.call(prompt, tag, self.out)
            except llm.LLMError as e2:
                raise Stop(str(e2))

    # ---------- things derived from the brief and the outline ----------

    @property
    def segments(self):
        return self.outline["segments"]

    @property
    def seg_ids(self):
        return [s["id"] for s in self.segments]

    def seg(self, sid):
        return next(s for s in self.segments if s["id"] == sid)

    def show(self):
        return fill("_show", listener=self.brief["listener"])

    def hosts_text(self):
        h = self.outline["hosts"]
        return "\n".join(f"Host {k} ({h[k]['role']}): {h[k]['angle']}" for k in ("A", "B"))

    def plan_text(self):
        o = self.outline
        lines = [f"Title: {o['title']}", self.hosts_text(), f"Goal (where the conversation is heading): {o['goal']}",
                 f"Closing thought: {o['closing_thought']}", f"Hook: {o['hook']}",
                 f"The tangent, in segment {o['tangent']['segment']}: {o['tangent']['topic']}. "
                 f"Way in: {o['tangent']['way_in']} Way out: {o['tangent']['way_out']}", "Held back:"]
        for w in o["withheld"]:
            lines.append(f"- {w['what']} Hinted at in segment {w['hinted_in']} ({w['hint']}), "
                         f"revealed in segment {w['revealed_in']}.")
        lines.append("Segments:")
        for s in self.segments:
            lines.append(self.segment_text(s, indent="   "))
        return "\n".join(lines)

    def segment_text(self, s, indent="", with_quotes=False):
        lines = [f"{s['id']}. {s['title']} ({s['minutes']:g} min, {s['words']} words). Goal: {s['goal']}",
                 f"{indent}Beats:"]
        lines += [f"{indent}- {b}" for b in s["beats"]]
        lines.append(f"{indent}Friction: {s['friction']}")
        lines.append(f"{indent}Ends on: {s['ends_on']}")
        if with_quotes:
            kp = {k["id"]: k for k in self.brief["key_points"]}
            lines.append(f"{indent}Key points to land here:")
            for kid in s["key_points"]:
                k = kp[kid]
                lines.append(f"{indent}- {kid}: {k['point']} (the document: \"{k['quote']}\")")
        else:
            lines.append(f"{indent}Key points: {', '.join(s['key_points']) or 'none'}")
        return "\n".join(lines)

    def notes_text(self):
        b = self.brief
        lines = [f"Summary: {b['summary']}", "", "Key points (id, weight, point):"]
        lines += [f"- {k['id']} [{k['weight']}] {k['point']}" for k in b["key_points"]]
        lines += ["", "Terms to explain the first time they come up:"]
        lines += [f"- {t['term']}: {t['plain']}" for t in b["terms"]]
        lines += ["", "Spoken forms (written in the document -> said aloud):", self.spoken_forms_text()]
        return "\n".join(lines)

    def spoken_forms_text(self):
        return "\n".join(f"- {f['written']} -> {f['spoken']}" + (f" ({f['note']})" if f.get("note") else "")
                         for f in self.brief["spoken_forms"])

    def target(self, sid, stage):
        words = self.seg(sid)["words"]
        return round(words * CLEAN_AIM) if stage == "clean" else words

    def budget_table(self, script, stage, only=None):
        rows = ["segment | target words | words now"]
        for sid in (only or self.seg_ids):
            now = segment_words(script[sid]) if sid in script else "-"
            rows.append(f"{sid} | {self.target(sid, stage)} | {now}")
        return "\n".join(rows)

    # ---------- episode assembly ----------

    def episode(self, script):
        turns, n = [], 0
        for sid in self.seg_ids:
            for t in script.get(sid, []):
                n += 1
                turns.append({"n": n, "segment": sid, "speaker": t["speaker"], "text": t["text"],
                              "backchannel": bool(t["backchannel"]),
                              "anchor": t["anchor"] if t["backchannel"] else None})
        wpm = int(self.wpm) if float(self.wpm).is_integer() else self.wpm
        minutes = int(self.minutes) if float(self.minutes).is_integer() else self.minutes
        return {
            "title": self.outline["title"], "source": self.source_rel, "minutes": minutes, "wordsPerMinute": wpm,
            "hosts": {k: {"role": self.outline["hosts"][k]["role"], "angle": self.outline["hosts"][k]["angle"]}
                      for k in ("A", "B")},
            "segments": [{"id": s["id"], "title": s["title"], "minutes": s["minutes"], "words": s["words"],
                          "goal": s["goal"]} for s in self.segments],
            "turns": turns,
        }

    # ---------- deterministic repairs ----------

    def repair(self, script, stage, log):
        """Put right in code what code can put right. Returns the script."""
        for sid in list(script):
            turns = []
            for t in script[sid]:
                t = dict(t)
                wrong = [b for b in ANY_BRACKET_RE.findall(t["text"]) if stage == "clean" or b not in SOUNDS]
                if wrong:
                    for b in wrong:
                        t["text"] = t["text"].replace(b, " ")
                    t["text"] = re.sub(r"\s+", " ", t["text"]).strip()
                    t["text"] = re.sub(r"\s+([,.;:!?])", r"\1", t["text"])
                    log.append(f"segment {sid}: removed {' '.join(wrong)} from a line")
                if t["backchannel"]:
                    if stage == "clean":
                        log.append(f"segment {sid}: dropped a backchannel from the clean script")
                        continue
                    prev = turns[-1] if turns else None
                    t["text"] = strip_sounds(t["text"])
                    anchor = (t["anchor"] or "").strip(" .,;:!?\"'’“”—-")
                    reason = None
                    if not prev or prev["backchannel"]:
                        reason = "it does not follow a main line"
                    elif prev["speaker"] == t["speaker"]:
                        reason = "it is by the same host as the line it reacts to"
                    elif not 1 <= count_words(t["text"]) <= 4:
                        reason = "it is not one to four words"
                    else:
                        if len(anchor.split()) > 1:
                            found = [w for w in anchor.split() if anchor_span(prev["text"], w)]
                            anchor = found[-1] if found else anchor
                        if len(anchor.split()) != 1 or anchor_span(prev["text"], anchor) is None:
                            reason = f"its anchor \"{t['anchor']}\" is not a word in the line above"
                    if reason:
                        log.append(f"segment {sid}: dropped backchannel \"{t['text']}\" because {reason}")
                        continue
                    t["anchor"] = anchor
                if not t["text"] or count_words(t["text"]) == 0:
                    if not t["backchannel"]:
                        log.append(f"segment {sid}: dropped a line with no words")
                    continue
                turns.append(t)
            script[sid] = self._merge(turns, sid, log)
        if stage == "spoken":
            self._thin_backchannels(script, log)
        return script

    def _merge(self, turns, sid, log):
        """Two main lines in a row by one host, with no backchannel between, become one."""
        out = []
        for t in turns:
            if out and not t["backchannel"] and not out[-1]["backchannel"] and out[-1]["speaker"] == t["speaker"]:
                out[-1]["text"] = out[-1]["text"].rstrip() + " " + t["text"]
                log.append(f"segment {sid}: joined two lines in a row by host {t['speaker']}")
            else:
                out.append(t)
        return out

    def _thin_backchannels(self, script, log):
        for sid in self.seg_ids:
            cap = math.floor(BC_CAP_PER_MINUTE * self.seg(sid)["minutes"])
            idx = [i for i, t in enumerate(script[sid]) if t["backchannel"]]
            if len(idx) > cap:
                keep = {idx[round(k * (len(idx) - 1) / max(cap - 1, 1))] for k in range(cap)} if cap else set()
                dropped = [i for i in idx if i not in keep]
                script[sid] = self._merge([t for i, t in enumerate(script[sid]) if i not in dropped], sid, log)
                log.append(f"segment {sid}: dropped {len(dropped)} backchannels to stay under "
                           f"{BC_CAP_PER_MINUTE:g} a minute")
        while True:
            all_bc = [(sid, i, bc_key(t["text"])) for sid in self.seg_ids
                      for i, t in enumerate(script[sid]) if t["backchannel"]]
            if len(all_bc) < lintmod.MIN_BC_FOR_SHARE:
                break
            word, n = Counter(k for _, _, k in all_bc).most_common(1)[0]
            if n / len(all_bc) <= BC_SHARE_CAP:
                break
            same = [(sid, i) for sid, i, k in all_bc if k == word]
            sid, i = same[len(same) // 2]
            script[sid] = self._merge([t for j, t in enumerate(script[sid]) if j != i], sid, log)
            log.append(f"segment {sid}: dropped one \"{word}\" backchannel (that wording was over "
                       f"{BC_SHARE_CAP:.0%} of them)")

    # ---------- problems a program can see ----------

    def problems(self, script, stage, only=None):
        """{segment_id: [problem, ...]} for segments that need a fix call."""
        ep = self.episode(script)
        report = lintmod.lint_episode(ep)
        by_n = {t["n"]: t for t in ep["turns"]}
        out = defaultdict(list)
        for check in report["checks"]:
            if check["id"] in ("budget", "turn_lengths", "backchannel_variety"):
                continue   # handled below with the chain's own, tighter numbers
            for f in check["failures"]:
                if f["segment"] is None:
                    continue
                where = ""
                if f["turn"] in by_n:
                    where = f"In the line beginning \"{' '.join(by_n[f['turn']]['text'].split()[:8])}\": "
                out[f["segment"]].append(where + f["message"])
        shares = {}
        for sid in self.seg_ids:
            mains = main_turns(script.get(sid, []))
            words, target = segment_words(script.get(sid, [])), self.target(sid, stage)
            if abs(words - target) > FIX_TOLERANCE * target:
                diff = words - target
                out[sid].append(f"The segment has {words} words of main lines; the target is {target}. "
                                + (f"Cut about {diff} words." if diff > 0 else f"Add about {-diff} words."))
            for t in mains:
                n = count_words(t["text"])
                if n > LONG_TURN:
                    out[sid].append(f"The line beginning \"{' '.join(t['text'].split()[:8])}\" is {n} words. "
                                    "Break it up or hand part of it to the other host (no line over sixty words).")
            if mains:
                shares[sid] = sum(1 for t in mains if count_words(t["text"]) < lintmod.SHORT_WORDS) / len(mains)
        all_mains = [t for sid in self.seg_ids for t in main_turns(script.get(sid, []))]
        if all_mains:
            share = sum(1 for t in all_mains if count_words(t["text"]) < lintmod.SHORT_WORDS) / len(all_mains)
            if share < SHORT_SHARE[stage]:
                for sid in sorted(shares, key=shares.get)[:2]:
                    out[sid].append(f"Too few short lines: only {shares[sid]:.0%} of this segment's lines are under "
                                    "eight words. Break some long exchanges into quick back-and-forth so that "
                                    "about a third of the lines are under eight words.")
        first = self.seg_ids[0]
        if first in script and "welcome to the deep dive" not in norm_plain(format_turns(script[first], False)):
            out[first].append("The words \"welcome to the deep dive\" are missing. One host says them once, "
                              "right after the hook.")
        if only is not None:
            out = {sid: v for sid, v in out.items() if sid in only}
        return dict(out)

    def fix_loop(self, script, stage, tag, log, only=None):
        for round_no in range(1, FIX_ROUNDS + 1):
            probs = self.problems(script, stage, only)
            if not probs:
                return script
            for sid in sorted(probs):
                self.say(f"    fixing segment {sid} ({len(probs[sid])} problem(s), round {round_no}): "
                         f"{probs[sid][0][:110]}")
                script[sid] = self.fix_segment(script, sid, stage, probs[sid], f"{tag}-fix{round_no}-s{sid}")
                self.repair(script, stage, log)
        left = self.problems(script, stage, only)
        for sid, items in left.items():
            for p in items:
                self.say(f"    still open after {FIX_ROUNDS} rounds, segment {sid}: {p[:140]}")
        return script

    def fix_segment(self, script, sid, stage, problems, tag):
        ids = self.seg_ids
        pos = ids.index(sid)
        s = self.seg(sid)
        target = self.target(sid, stage)
        first = "A"
        if pos > 0:
            first = "B" if main_turns(script[ids[pos - 1]])[-1]["speaker"] == "A" else "A"
        last_rule = ""
        if pos + 1 < len(ids) and ids[pos + 1] in script:
            nxt = main_turns(script[ids[pos + 1]])[0]["speaker"]
            last_rule = f" The last main line is spoken by host {'B' if nxt == 'A' else 'A'}."
        prompt = fill(
            "fix", show=self.show(), hosts=self.hosts_text(), source=self.source,
            script=format_script(script, ids, backchannels=(stage == "spoken")), id=sid, title=s["title"],
            segment_plan=self.segment_text(s), segment_text=format_turns(script[sid], stage == "spoken"),
            problems=bullet(problems), target=target, current=segment_words(script[sid]),
            low=round(target * (1 - FIX_TOLERANCE)) + 1, high=round(target * (1 + FIX_TOLERANCE)) - 1,
            first_speaker=first, last_speaker_rule=last_rule,
            format_rules=fill("_format_spoken" if stage == "spoken" else "_format_clean").strip())
        return self.ask(tag, prompt, lambda r: parse_dialogue(r, ids, only=[sid]))[sid]

    # ---------- pass 1: brief ----------

    def run_brief(self):
        def parse(reply):
            b = extract_json(reply)
            for key in ("title", "summary", "listener"):
                if not isinstance(b.get(key), str) or not b[key].strip():
                    raise ValueError(f"'{key}' must be a non-empty string")
            for key, least in (("themes", 2), ("key_points", 12), ("surprises", 3), ("disagreements", 3),
                               ("hook_candidates", 2), ("terms", 1), ("spoken_forms", 1)):
                if not isinstance(b.get(key), list) or len(b[key]) < least:
                    raise ValueError(f"'{key}' must be a list of at least {least}")
            seen = set()
            for k in b["key_points"]:
                if not isinstance(k, dict) or not all(isinstance(k.get(f), str) and k[f].strip()
                                                       for f in ("id", "point", "quote")):
                    raise ValueError("every key point needs an id, a point and a quote")
                if k["id"] in seen:
                    raise ValueError(f"key point id {k['id']} is used twice")
                seen.add(k["id"])
                if k.get("weight") not in ("must", "should", "nice"):
                    raise ValueError(f"key point {k['id']}: weight must be must, should or nice")
                k["quote_found"] = quote_in_source(k["quote"], self.source_norm)
            bad = [k["id"] for k in b["key_points"] if not k["quote_found"]]
            if len(bad) > len(b["key_points"]) / 4:
                raise ValueError("these key point quotes are not in the document word for word: "
                                 + ", ".join(bad) + ". Copy each quote exactly from one passage.")
            if not any(k["weight"] == "must" for k in b["key_points"]):
                raise ValueError("no key point is marked must")
            for s in b["surprises"]:
                if not isinstance(s, dict) or not isinstance(s.get("what"), str):
                    raise ValueError("every surprise needs 'what'")
                s["quote_found"] = quote_in_source(s.get("quote", ""), self.source_norm)
            for t in b["terms"]:
                if not isinstance(t, dict) or not all(isinstance(t.get(f), str) for f in ("term", "plain")):
                    raise ValueError("every term needs 'term' and 'plain'")
            for f in b["spoken_forms"]:
                if not isinstance(f, dict) or not all(isinstance(f.get(x), str) for x in ("written", "spoken")):
                    raise ValueError("every spoken form needs 'written' and 'spoken'")
            for key in ("disagreements", "hook_candidates"):
                if not all(isinstance(x, str) for x in b[key]):
                    raise ValueError(f"'{key}' must be a list of strings")
            return b

        prompt = fill("brief", minutes=f"{self.minutes:g}", source=self.source)
        brief = self.ask("brief", prompt, parse)
        missing = [k["id"] for k in brief["key_points"] if not k["quote_found"]]
        self.say(f"    {len(brief['key_points'])} key points, {len(brief['spoken_forms'])} spoken forms"
                 + (f"; quotes not found for {', '.join(missing)}" if missing else "; every quote found in the source"))
        return brief

    # ---------- pass 2: outline ----------

    def run_outline(self):
        b = self.brief
        brief_text = "\n".join([
            f"Summary: {b['summary']}", f"Listener: {b['listener']}", "", "Themes:",
            bullet(f"{t.get('id', '')} {t.get('theme', '')}: {t.get('why_it_matters', '')}" for t in b["themes"]), "",
            "Key points (id, weight, where, point):",
            bullet(f"{k['id']} [{k['weight']}] ({k.get('where', '')}) {k['point']}" for k in b["key_points"]), "",
            "Surprises:", bullet(s["what"] for s in b["surprises"]), "",
            "Where two readers could disagree:", bullet(b["disagreements"]), "",
            "Hook candidates:", bullet(b["hook_candidates"])])
        max_seg = max(3.0, round(self.minutes * 0.3 * 2) / 2)
        kp_ids = {k["id"] for k in b["key_points"]}
        must = {k["id"] for k in b["key_points"] if k["weight"] == "must"}

        def parse(reply):
            o = extract_json(reply)
            for key in ("title", "goal", "closing_thought", "hook"):
                if not isinstance(o.get(key), str) or not o[key].strip():
                    raise ValueError(f"'{key}' must be a non-empty string")
            hosts = o.get("hosts")
            if not isinstance(hosts, dict) or set(hosts) != {"A", "B"}:
                raise ValueError("'hosts' must have exactly A and B")
            for h in ("A", "B"):
                for key in ("role", "angle"):
                    if not isinstance(hosts[h].get(key), str) or not hosts[h][key].strip():
                        raise ValueError(f"hosts.{h}.{key} must be a non-empty string")
            if norm_plain(hosts["A"]["angle"]) == norm_plain(hosts["B"]["angle"]):
                raise ValueError("the two hosts need different angles")
            segs = o.get("segments")
            if not isinstance(segs, list) or not 5 <= len(segs) <= 7:
                raise ValueError("there must be 5 to 7 segments")
            assigned = []
            for i, s in enumerate(segs, start=1):
                if not isinstance(s, dict) or s.get("id") != i:
                    raise ValueError("segment ids must count 1, 2, 3... in order")
                if i in (1, len(segs)) and not str(s.get("friction") or "").strip():
                    s["friction"] = "none"   # the hook and the close may have no disagreement in them
                for key in ("title", "goal", "friction", "ends_on"):
                    if not isinstance(s.get(key), str) or not s[key].strip():
                        raise ValueError(f"segment {i}: '{key}' must be a non-empty string")
                if not isinstance(s.get("minutes"), (int, float)) or s["minutes"] <= 0:
                    raise ValueError(f"segment {i}: 'minutes' must be a positive number")
                if not isinstance(s.get("beats"), list) or len(s["beats"]) < 2 or not all(
                        isinstance(x, str) for x in s["beats"]):
                    raise ValueError(f"segment {i}: 'beats' must be a list of at least two strings")
                if not isinstance(s.get("key_points"), list):
                    raise ValueError(f"segment {i}: 'key_points' must be a list of ids")
                unknown = [k for k in s["key_points"] if k not in kp_ids]
                if unknown:
                    raise ValueError(f"segment {i}: unknown key point ids {unknown}")
                assigned += s["key_points"]
            lost = sorted(must - set(assigned))
            if lost:
                raise ValueError(f"these 'must' key points are not assigned to any segment: {', '.join(lost)}")
            total = sum(s["minutes"] for s in segs)
            if abs(total - self.minutes) > 0.2 * self.minutes:
                raise ValueError(f"segment minutes add up to {total:g}, not {self.minutes:g}")
            tangent = o.get("tangent")
            if not isinstance(tangent, dict) or tangent.get("segment") not in range(2, len(segs)) or not all(
                    isinstance(tangent.get(k), str) and tangent[k].strip() for k in ("topic", "way_in", "way_out")):
                raise ValueError("'tangent' needs a middle segment number, a topic, a way_in and a way_out")
            held = o.get("withheld")
            if not isinstance(held, list) or len(held) < 2:
                raise ValueError("'withheld' needs at least two items")
            for w in held:
                if not isinstance(w, dict) or not all(isinstance(w.get(k), str) and w[k].strip()
                                                       for k in ("what", "hint")):
                    raise ValueError("every withheld item needs 'what' and 'hint'")
                hi, ri = w.get("hinted_in"), w.get("revealed_in")
                if not (isinstance(hi, int) and isinstance(ri, int) and 1 <= hi < ri <= len(segs)):
                    raise ValueError("every withheld item needs hinted_in earlier than revealed_in, both segment ids")
            self._set_minutes(segs)
            return o

        prompt = fill("outline", minutes=f"{self.minutes:g}", show=self.show(), source=self.source,
                      brief=brief_text, min_segments=5, max_segments=7, max_segment_minutes=f"{max_seg:g}")
        outline = self.ask("outline", prompt, parse)
        self.say("    " + "; ".join(f"{s['id']}. {s['title']} {s['minutes']:g}m/{s['words']}w"
                                    for s in outline["segments"]))
        return outline

    def _set_minutes(self, segs):
        """Make the minutes add up exactly, in half-minute steps, and set each word budget."""
        scale = self.minutes / sum(s["minutes"] for s in segs)
        for s in segs:
            s["minutes"] = max(1.0, round(s["minutes"] * scale * 2) / 2)
        residual = round(self.minutes - sum(s["minutes"] for s in segs), 2)
        middle = segs[1:-1] or segs
        while abs(residual) > 1e-9:
            step = math.copysign(min(0.5, abs(residual)), residual)
            pick = (max if step < 0 else min)(middle, key=lambda s: s["minutes"])
            pick["minutes"] = round(pick["minutes"] + step, 2)
            residual = round(residual - step, 2)
        for s in segs:
            s["minutes"] = int(s["minutes"]) if float(s["minutes"]).is_integer() else s["minutes"]
            s["words"] = round(s["minutes"] * self.wpm)

    # ---------- pass 3: draft ----------

    def run_draft(self, done):
        ids = self.seg_ids
        script = {int(k): v for k, v in done.items()}
        tangent_seg = self.outline["tangent"]["segment"]
        for pos, sid in enumerate(ids):
            if sid in script:
                continue
            s = self.seg(sid)
            target = self.target(sid, "clean")
            first = "A"
            if pos > 0:
                first = "B" if main_turns(script[ids[pos - 1]])[-1]["speaker"] == "A" else "A"
            rules = []
            if pos == 0:
                rules.append("- This is the opening. Line one is the hook itself, said to the listener, with nothing "
                             "before it. Once the hook has landed (a few lines, with both hosts in it), one host says "
                             "\"welcome to the deep dive\" as part of a sentence, and between them they say in a line "
                             "or two what the document is and what question this conversation is going to answer. "
                             "No list of what is coming.")
            else:
                rules.append("- This segment starts in mid-conversation. Its first line is simply the next thing said "
                             "after the last line of the script so far. No greeting, no recap, no announcing a topic "
                             "(\"so, let's talk about...\"): the first line is already about the thing.")
            if sid == tangent_seg:
                rules.append("- This segment holds the episode's one tangent (see the plan). Go in properly, stay in "
                             "for a while, and have one host pull the conversation back out.")
            if pos == len(ids) - 1:
                rules.append("- This is the close. It lands the closing thought from the plan. It brings in no new "
                             "facts and does not recap the episode. Every statement of fact in it has to be something "
                             "the document says outright, kept close to the document's own words: a program will "
                             "check each one against the document. What the hosts make of those facts is said as "
                             "their own view or left as a question for the listener. The last line is short.")
            held = self.outline["withheld"]
            so_far = format_script(script, ids[:pos], backchannels=False) if pos else \
                "(nothing yet: you are writing the opening)"

            def parse(reply, sid=sid, first=first, target=target, pos=pos):
                turns = parse_dialogue(reply, ids, only=[sid])[sid]
                turns = self._merge([t for t in turns if not t["backchannel"]], sid, [])
                if turns[0]["speaker"] != first:
                    raise ValueError(f"the first line must be spoken by host {first}")
                words = segment_words(turns)
                if abs(words - target) > 0.2 * target:
                    raise ValueError(f"the segment is {words} words; it must be about {target} "
                                     f"(between {round(target * 0.9)} and {round(target * 1.1)})")
                if pos == 0 and "welcome to the deep dive" not in norm_plain(format_turns(turns)):
                    raise ValueError("the opening must contain the words \"welcome to the deep dive\"")
                return turns

            prompt = fill(
                "draft", show=self.show(), plan=self.plan_text(), source=self.source, notes=self.notes_text(),
                so_far=so_far, id=sid, count=len(ids), segment=self.segment_text(s, with_quotes=True),
                position_rules="\n".join(rules), first_speaker=first,
                hold=" | ".join(w["what"] for w in held if w["revealed_in"] > sid) or "nothing",
                hint=" | ".join(f"{w['what']} ({w['hint']})" for w in held if w["hinted_in"] == sid) or "nothing",
                reveal=" | ".join(w["what"] for w in held if w["revealed_in"] == sid) or "nothing new",
                target=target, low=round(target * 0.93), high=round(target * 1.07))
            script[sid] = self.ask(f"draft-s{sid}", prompt, parse)
            self.say(f"    segment {sid}: {segment_words(script[sid])} words (target {target}), "
                     f"{len(script[sid])} lines")
            write_json(self.path("draft"), {"complete": False, "script": script})
        return script

    # ---------- pass 4: critique ----------

    def measure(self, script):
        """Facts about the draft that code can count, for the critique."""
        lines = [self.budget_table(script, "clean")]
        mains = [t for sid in self.seg_ids for t in main_turns(script[sid])]
        counts = [count_words(t["text"]) for t in mains]
        short = sum(1 for n in counts if n < lintmod.SHORT_WORDS) / len(counts)
        lines.append(f"Main lines: {len(counts)}. Under eight words: {short:.0%}. Over forty words: "
                     f"{sum(1 for n in counts if n > 40)}. Longest: {max(counts)} words.")
        openers = Counter(re.sub(r"[^a-z']", "", norm_plain(t["text"]).split()[0]) for t in mains if t["text"].split())
        common = [f"\"{w}\" x{n}" for w, n in openers.most_common(8) if n >= max(4, len(mains) * 0.06)]
        lines.append("Most common first words of a line: " + (", ".join(common) or "none stands out"))
        agree = sum(1 for t in mains if re.match(
            r"^(exactly|right|absolutely|totally|yes|yeah|precisely|that's right|correct)\b", norm_plain(t["text"])))
        lines.append(f"Lines that open with plain agreement (exactly, right, yes, absolutely...): {agree} of {len(mains)}")
        grams = Counter()
        for t in mains:
            words = [re.sub(r"[^a-z0-9'-]", "", w) for w in norm_plain(strip_sounds(t["text"])).split()]
            words = [w for w in words if w]
            for n in (5, 4, 3):
                for i in range(len(words) - n + 1):
                    g = tuple(words[i:i + n])
                    if sum(1 for w in g if w not in STOPWORDS and len(w) > 3) >= 2:
                        grams[g] += 1
        repeated, kept = [], []
        for g, n in sorted(grams.items(), key=lambda kv: (-len(kv[0]), -kv[1])):
            text = " ".join(g)
            if n >= 3 and not any(text in k for k in kept):
                kept.append(text)
                repeated.append(f"\"{text}\" x{n}")
        lines.append("Phrases used three or more times: " + (", ".join(repeated[:15]) or "none"))
        hits = Counter(p for sid in self.seg_ids for t in main_turns(script[sid])
                       for p in lintmod.banned_hits(t["text"], sid == self.seg_ids[0], self.banned))
        lines.append("Banned phrases present: " + (", ".join(f"\"{p}\" x{n}" for p, n in hits.items()) or "none"))
        return "\n".join(lines)

    def run_critique(self, draft):
        ids = self.seg_ids

        def parse(reply):
            c = extract_json(reply)
            for key in ("hook", "coverage", "grounding", "repetition", "tension", "shape", "budget", "ear"):
                if not isinstance(c.get(key), dict) or not isinstance(c[key].get("score"), int) \
                        or not 1 <= c[key]["score"] <= 5:
                    raise ValueError(f"'{key}' needs a whole-number score from 1 to 5")
            if not isinstance(c["grounding"].get("unsupported"), list):
                raise ValueError("'grounding.unsupported' must be a list")
            segs = c.get("segments")
            if not isinstance(segs, list) or [s.get("id") for s in segs if isinstance(s, dict)] != ids:
                raise ValueError(f"'segments' must have one entry for each of the segments {ids}, in order")
            for s in segs:
                if not isinstance(s.get("instructions"), list):
                    raise ValueError(f"segment {s['id']}: 'instructions' must be a list")
            if not isinstance(c.get("whole_script", []), list):
                raise ValueError("'whole_script' must be a list")
            return c

        prompt = fill("critique", show=self.show(), plan=self.plan_text(), source=self.source,
                      key_points=bullet(f"{k['id']} [{k['weight']}] {k['point']}" for k in self.brief["key_points"]),
                      script=format_script(draft, ids, backchannels=False), stats=self.measure(draft))
        c = self.ask("critique", prompt, parse)
        self.say("    scores: " + ", ".join(f"{k} {c[k]['score']}" for k in
                                             ("hook", "coverage", "grounding", "repetition", "tension", "shape",
                                              "budget", "ear"))
                 + f"; {len(c['grounding']['unsupported'])} unsupported line(s) flagged")
        return c

    def critique_text(self, c, only=None):
        lines = []
        for key in ("hook", "coverage", "grounding", "repetition", "tension", "shape", "budget", "ear"):
            item = c[key]
            lines.append(f"{key.upper()} (score {item['score']} of 5)")
            for p in item.get("problems", []) or []:
                lines.append(f"- {p}")
            for m in item.get("missing", []) or []:
                if isinstance(m, dict):
                    lines.append(f"- Missing {m.get('key_point', '')} (segment {m.get('segment', '?')}): {m.get('note', '')}")
            for o in item.get("overweight", []) or []:
                lines.append(f"- Overweight: {o}")
            for u in item.get("unsupported", []) or []:
                if isinstance(u, dict):
                    lines.append(f"- Not supported, segment {u.get('segment', '?')}: \"{u.get('line', '')}\". "
                                 f"{u.get('problem', '')} Fix: {u.get('fix', '')}")
        lines.append("ACROSS THE WHOLE SCRIPT")
        lines.append(bullet(c.get("whole_script", [])))
        for s in c["segments"]:
            if only and s["id"] not in only:
                continue
            lines.append(f"SEGMENT {s['id']}")
            lines.append(bullet(s["instructions"], "(nothing to change)"))
        return "\n".join(lines)

    # ---------- pass 5: revise ----------

    def run_revise(self, draft, critique):
        ids = self.seg_ids
        log = []
        prompt = self._revise_prompt(draft, self.critique_text(critique), ids)
        script = self.ask("revise", prompt, lambda r: parse_dialogue(r, ids))
        self.repair(script, "clean", log)
        script = self.fix_loop(script, "clean", "revise", log)
        self.say("    " + "; ".join(f"s{sid} {segment_words(script[sid])}/{self.target(sid, 'clean')}" for sid in ids))
        return script, log

    def _revise_prompt(self, script, notes, scope_ids):
        ids = self.seg_ids
        if scope_ids == ids:
            scope = "Rewrite the whole script: every segment, in order."
        else:
            scope = (f"Rewrite only segment {scope_ids[0]}. The other segments are final and are shown so that "
                     "yours joins them. Output only that one segment.")
        banned = ", ".join(f"\"{r['phrase']}\"" for r in self.banned if not r["after_first"])
        return fill("revise", show=self.show(), plan=self.plan_text(), source=self.source, notes=self.notes_text(),
                    script=format_script(script, ids, backchannels=False), critique=notes,
                    budget=self.budget_table(script, "clean", scope_ids), scope=scope, banned=banned)

    # ---------- pass 6: spoken ----------

    def run_spoken(self, revised):
        ids = self.seg_ids
        log = []
        prompt = self._spoken_prompt(revised, ids, None)
        script = self.ask("spoken", prompt, lambda r: parse_dialogue(r, ids))
        self.repair(script, "spoken", log)
        script = self.fix_loop(script, "spoken", "spoken", log)
        bcs = sum(1 for sid in ids for t in script[sid] if t["backchannel"])
        self.say("    " + "; ".join(f"s{sid} {segment_words(script[sid])}/{self.target(sid, 'spoken')}" for sid in ids)
                 + f"; {bcs} backchannels; {len(log)} repair(s) in code")
        return script, log

    def _spoken_prompt(self, revised, scope_ids, spoken_rest):
        minutes = sum(self.seg(s)["minutes"] for s in scope_ids)
        bc_high = max(1, round(minutes * 2.2))
        context = ""
        if spoken_rest is not None:
            context = ("THE REST OF THE EPISODE, ALREADY IN SPOKEN FORM\nFor context, and so the voices match. "
                       "Do not rewrite it and do not output it.\n"
                       + format_script(spoken_rest, [s for s in self.seg_ids if s not in scope_ids]))
        return fill(
            "spoken", hosts=self.hosts_text(),
            cutoffs=f"{max(1, round(minutes / 3.5))} to {max(2, round(minutes / 2.5))}",
            sounds=max(1, round(minutes * 0.7)), fillers=max(2, round(minutes * 1.6)), bc_low=max(1, round(minutes * 1.3)), bc_high=bc_high,
            bc_same=max(2, round(bc_high * 0.18)), spoken_forms=self.spoken_forms_text(),
            budget=self.budget_table(revised, "spoken", scope_ids), context=context,
            script=format_script(revised, scope_ids, backchannels=False), problems="")

    # ---------- pass 7: ground ----------

    def close_lines(self, spoken):
        close = self.seg_ids[-1]
        return [t for t in self.episode(spoken)["turns"] if t["segment"] == close and not t["backchannel"]]

    def ground_once(self, spoken, tag):
        """Ask for claims and quotes, then check the quotes in code."""
        lines = self.close_lines(spoken)
        numbers = [t["n"] for t in lines]
        listing = "\n".join(f"[{t['n']}] {t['speaker']}: {strip_sounds(t['text'])}" for t in lines)

        def parse(reply):
            g = extract_json(reply)
            rows = g.get("lines")
            if not isinstance(rows, list):
                raise ValueError("'lines' must be a list")
            got = [r.get("n") for r in rows if isinstance(r, dict)]
            if sorted(got) != sorted(numbers):
                raise ValueError(f"'lines' must cover each of these line numbers exactly once: {numbers}")
            for r in rows:
                if not isinstance(r.get("claims"), list):
                    raise ValueError(f"line {r['n']}: 'claims' must be a list")
                for c in r["claims"]:
                    if not isinstance(c, dict) or not isinstance(c.get("claim"), str) \
                            or not isinstance(c.get("quote"), str) \
                            or c.get("verdict") not in ("supported", "unsupported"):
                        raise ValueError(f"line {r['n']}: every claim needs 'claim', 'quote' and a verdict of "
                                         "supported or unsupported")
                    if c["verdict"] == "unsupported" and not c["quote"].strip() \
                            and not str(c.get("problem") or "").strip():
                        raise ValueError(f"line {r['n']}: an unsupported claim needs a reason in 'problem'")
                if not r["claims"] and not str(r.get("no_claim_reason") or "").strip():
                    raise ValueError(f"line {r['n']}: give claims, or say in 'no_claim_reason' why there are none")
            return g

        def check(g):
            by_n = {t["n"]: t for t in lines}
            claims, plain = [], []
            for r in sorted(g["lines"], key=lambda r: r["n"]):
                t = by_n[r["n"]]
                if not r["claims"]:
                    plain.append({"n": r["n"], "speaker": t["speaker"], "text": t["text"],
                                  "reason": r.get("no_claim_reason", "")})
                for c in r["claims"]:
                    found = quote_in_source(c["quote"], self.source_norm)
                    long_enough = len(norm_quote(c["quote"]).split()) >= MIN_QUOTE_WORDS
                    ok = c["verdict"] == "supported" and found and long_enough
                    why = ""
                    if c["verdict"] != "supported":
                        why = "the checker found no support in the source: " + str(c.get("problem", ""))
                    elif not found:
                        why = "the quote is not in the source word for word"
                    elif not long_enough:
                        why = f"the quote is shorter than {MIN_QUOTE_WORDS} words"
                    claims.append({"n": r["n"], "speaker": t["speaker"], "line": t["text"], "claim": c["claim"],
                                   "quote": c["quote"], "verdict": c["verdict"], "quote_found_in_source": found,
                                   "ok": ok, "problem": why})
            return claims, plain

        g = self.ask(tag, fill("ground", source=self.source, lines=listing, retry=""), parse)
        claims, plain = check(g)
        # Two kinds of answer get one more go before the claim counts as failed: "supported" with a
        # quote that is not exact, and "unsupported" that nonetheless comes with a quote.
        misquoted = [c for c in claims if c["verdict"] == "supported" and not c["ok"]]
        mixed = [c for c in claims if c["verdict"] == "unsupported" and c["quote"].strip()]
        for c in mixed:
            c["problem"] = "marked unsupported, yet a quote was given: decide which it is"
        if misquoted or mixed:
            retry = ("\nA PROGRAM COULD NOT ACCEPT THESE ANSWERS FROM YOUR LAST REPLY\n"
                     + bullet(f"line {c['n']}, claim \"{c['claim']}\": quote \"{c['quote']}\" ({c['problem']})"
                              for c in misquoted + mixed)
                     + "\nAnswer again for every line. For these claims, either copy the supporting words exactly "
                       "from one passage of the document and mark the claim supported, or mark it unsupported with "
                       "an empty quote and the reason in \"problem\".\n")
            self.say(f"    {len(misquoted)} quote(s) not found word for word, {len(mixed)} mixed verdict(s); "
                     "asking the checker again")
            g = self.ask(tag + "-requote", fill("ground", source=self.source, lines=listing, retry=retry), parse)
            claims, plain = check(g)
        return claims, plain

    def run_ground(self, revised, spoken):
        """Check the close; rewrite it and check again, up to GROUND_REWRITES times."""
        close = self.seg_ids[-1]
        attempts = []
        log = []
        for attempt in range(GROUND_REWRITES + 1):
            claims, plain = self.ground_once(spoken, f"ground-{attempt + 1}")
            failed = [c for c in claims if not c["ok"]]
            attempts.append({"attempt": attempt + 1, "claims": len(claims), "failed": len(failed),
                             "failed_claims": failed})
            self.say(f"    attempt {attempt + 1}: {len(claims)} claims in the close, {len(failed)} without a real quote")
            if not failed or attempt == GROUND_REWRITES:
                break
            notes = ("A fact check of the close against the document failed. These claims have no exact supporting "
                     "passage in the document. For each one: say only what the document says, in words close to the "
                     "document's, or turn it into the host's own openly personal view or a question, or cut it.\n"
                     + bullet(f"In the line \"{strip_sounds(c['line'])}\": the claim \"{c['claim']}\" failed "
                              f"({c['problem']})" for c in failed)
                     + "\nClaims in the close that did pass, which you may keep as they are:\n"
                     + bullet(f"\"{c['claim']}\" (the document: \"{c['quote']}\")" for c in claims if c["ok"]))
            self.say(f"    rewriting the close (rewrite {attempt + 1} of {GROUND_REWRITES})")
            new = self.ask(f"revise-close-{attempt + 1}", self._revise_prompt(revised, notes, [close]),
                           lambda r: parse_dialogue(r, self.seg_ids, only=[close]))
            revised[close] = new[close]
            self.repair(revised, "clean", log)
            self.fix_loop(revised, "clean", f"revise-close-{attempt + 1}", log, only=[close])
            write_json(self.path("revise"), {"complete": True, "script": revised, "repairs": log,
                                             "note": "the close was rewritten after a failed grounding check"})
            new = self.ask(f"spoken-close-{attempt + 1}", self._spoken_prompt(revised, [close], spoken),
                           lambda r: parse_dialogue(r, self.seg_ids, only=[close]))
            spoken[close] = new[close]
            self.repair(spoken, "spoken", log)
            self.fix_loop(spoken, "spoken", f"spoken-close-{attempt + 1}", log, only=[close])
            write_json(self.path("spoken"), {"complete": True, "script": spoken, "repairs": log,
                                             "note": "the close was rewritten after a failed grounding check"})
        result = {
            "source": self.source_rel, "segment": close, "pass": not failed, "attempts": len(attempts),
            "claims_checked": len(claims), "claims_failed": len(failed),
            "how_checked": ("A model listed every factual claim in the closing segment with a quote from the source. "
                            "Code then searched the source for each quote (" + QUOTE_NORMALISATION + "). A claim "
                            "passes only if the model marked it supported and its quote was found. Code proves the "
                            f"quote exists and is at least {MIN_QUOTE_WORDS} words; that the quote supports the "
                            "claim, and that no claim was left out of the list, rest on the model."),
            "claims": claims, "lines_without_claims": plain, "history": attempts,
        }
        return result, revised, spoken


def load_script(path):
    data = read_json(path)
    return {int(k): v for k, v in data["script"].items()}, data


def run(args):
    out = Path(args.out)
    chain = Chain(args.source, args.minutes, args.wpm, out)
    say = chain.say

    if args.redo:
        start = PASSES.index(args.redo)
        for name in PASSES[start:]:
            chain.path(name).unlink(missing_ok=True)
        for name in FINAL_FILES:
            (out / name).unlink(missing_ok=True)

    settings = {"source": chain.source_rel, "minutes": args.minutes, "wpm": args.wpm}
    settings_path = out / "settings.json"
    if settings_path.exists() and read_json(settings_path) != settings and chain.path("outline").exists():
        raise Stop("this folder holds a run with other settings (" + str(read_json(settings_path))
                   + "). Use another --out, or --redo brief to start again here.", resume=False)
    write_json(settings_path, settings)

    calls_before = len(llm.calls_made(out))
    say(f"chain: {chain.source_rel} -> {out}  ({args.minutes:g} min at {args.wpm:g} wpm, "
        f"{round(args.minutes * args.wpm)} words)  model: {llm.describe()}")

    def stage(name, number):
        say(f"[{number}/7] {name}" + ("  (saved result found, skipping)" if chain.path(name).exists() else ""))
        return chain.path(name).exists()

    def stop_here(name):
        if args.stop_after == name:
            say(f"chain: stopped after {name}, as asked")
            return True
        return False

    if stage("brief", 1):
        chain.brief = read_json(chain.path("brief"))
    else:
        chain.brief = chain.run_brief()
        write_json(chain.path("brief"), chain.brief)
    if stop_here("brief"):
        return 0

    if stage("outline", 2):
        chain.outline = read_json(chain.path("outline"))
    else:
        chain.outline = chain.run_outline()
        write_json(chain.path("outline"), chain.outline)
    if stop_here("outline"):
        return 0

    draft_done = {}
    if chain.path("draft").exists():
        draft_done, meta = load_script(chain.path("draft"))
        if not meta.get("complete"):
            say(f"[3/7] draft  (carrying on after segment(s) {sorted(draft_done)})")
            draft = chain.run_draft(draft_done)
            write_json(chain.path("draft"), {"complete": True, "script": draft})
        else:
            say("[3/7] draft  (saved result found, skipping)")
            draft = draft_done
    else:
        say("[3/7] draft")
        draft = chain.run_draft({})
        write_json(chain.path("draft"), {"complete": True, "script": draft})
    if stop_here("draft"):
        return 0

    if stage("critique", 4):
        critique = read_json(chain.path("critique"))
    else:
        critique = chain.run_critique(draft)
        write_json(chain.path("critique"), critique)
    if stop_here("critique"):
        return 0

    if stage("revise", 5):
        revised, _ = load_script(chain.path("revise"))
    else:
        revised, log = chain.run_revise(draft, critique)
        write_json(chain.path("revise"), {"complete": True, "script": revised, "repairs": log})
    if stop_here("revise"):
        return 0

    if stage("spoken", 6):
        spoken, _ = load_script(chain.path("spoken"))
    else:
        spoken, log = chain.run_spoken(revised)
        write_json(chain.path("spoken"), {"complete": True, "script": spoken, "repairs": log})
    if stop_here("spoken"):
        return 0

    if stage("ground", 7):
        grounding = read_json(chain.path("ground"))
    else:
        grounding, revised, spoken = chain.run_ground(revised, spoken)
        write_json(chain.path("ground"), grounding)

    # ---- the episode file and what is made from it ----
    episode = chain.episode(spoken)
    write_json(out / "episode.json", episode)
    report = {"episode": "episode.json", **lintmod.lint_episode(episode)}
    write_json(out / "lint.json", report)
    info = adapters.write_all(out / "episode.json")

    calls = llm.calls_made(out)
    by_pass = Counter(re.sub(r"-.*$", "", c["tag"]) for c in calls)
    write_json(out / "run.json", {
        "settings": settings, "model_command": llm.describe(),
        "model_calls_in_folder": len(calls), "model_calls_this_run": len(calls) - calls_before,
        "model_calls_by_pass": dict(by_pass), "seconds_in_model_calls": round(sum(c.get("seconds", 0) for c in calls)),
        "words": report["stats"].get("words"), "word_budget": report["stats"].get("word_budget"),
        "lint_pass": report["pass"], "grounding_pass": grounding["pass"], "gemini_split": info,
    })

    say("")
    say(f"lint: {'PASS' if report['pass'] else 'FAIL'}")
    say(lintmod.summarise(report))
    say(f"grounding: {'PASS' if grounding['pass'] else 'FAIL'}  ({grounding['claims_checked']} claims in the close, "
        f"{grounding['claims_failed']} without a real quote, {grounding['attempts']} attempt(s))")
    for c in grounding["claims"]:
        if not c["ok"]:
            say(f"  - line {c['n']}: \"{c['claim']}\": {c['problem']}")
    say(f"words: {report['stats'].get('words')} of {report['stats'].get('word_budget')}; "
        f"model calls: {len(calls) - calls_before} this run, {len(calls)} in this folder")
    say(f"wrote: {out / 'episode.json'}, lint.json, grounding.json, script.txt, gemini-1.txt, gemini-2.txt")
    return 0 if report["pass"] and grounding["pass"] else 1


def main():
    ap = argparse.ArgumentParser(description="Write a two-host walk-through script from a long document.")
    ap.add_argument("source", help="the document, as markdown or plain text")
    ap.add_argument("--minutes", type=float, default=15.0, help="length of the episode (default 15)")
    ap.add_argument("--wpm", type=float, default=153.0, help="words a minute of the voice (default 153)")
    ap.add_argument("--out", required=True, help="output folder, for example episodes/<slug>")
    ap.add_argument("--redo", choices=PASSES, help="run this pass again, and every pass after it")
    ap.add_argument("--stop-after", choices=PASSES, help="stop once this pass has been saved")
    args = ap.parse_args()
    if not Path(args.source).is_file():
        print(f"chain: no such file: {args.source}", file=sys.stderr)
        return 2
    try:
        return run(args)
    except Stop as e:
        print(f"chain: stopped: {e}", file=sys.stderr)
        if e.resume:
            print("Run the same command again to carry on from the last saved pass.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
