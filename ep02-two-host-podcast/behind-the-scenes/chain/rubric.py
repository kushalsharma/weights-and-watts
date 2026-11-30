#!/usr/bin/env python3
"""Score two scripts against each other with a model as judge.

    python3 chain/rubric.py <source.md> <script-1> <script-2> [--names old new] [--out rubric.json]

Each script is a line-format file ("A: ..." / "B: ...") or an episode.json.
The judge sees them as "X" and "Y" with no file names, and is asked twice with
the order swapped, so a liking for whichever comes first cancels out.

This is weak evidence. A model is judging scripts that a model wrote, on a
rubric a model was given. Use it to spot a large gap or a regression, and do
not treat a small difference as a result. Listening is the real test.
"""

import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import llm  # noqa: E402
from adapters import to_line_script  # noqa: E402
from chain import fill  # noqa: E402
from common import ROOT, extract_json, read_json, write_json  # noqa: E402

CRITERIA = ["hook", "coverage", "tension", "speech", "grounding", "pacing"]
CRITERIA_LABELS = {"hook": "hook", "coverage": "coverage of the source", "tension": "tension between the hosts",
                   "speech": "speech-likeness", "grounding": "grounding", "pacing": "pacing"}
CAVEAT = ("Weak evidence: a model is judging model-written scripts. The judge shares the writer's tastes and blind "
          "spots, two calls is a tiny sample, and nothing here measures how the script sounds when voiced. "
          "Treat a large gap as a hint and a small one as noise.")


def load_script(path):
    """Dialogue lines only: comment lines and blank lines dropped, so nothing names the file's origin."""
    path = Path(path)
    text = to_line_script(read_json(path)) if path.suffix == ".json" else path.read_text(encoding="utf-8")
    lines = [ln.strip() for ln in text.splitlines() if ln.strip() and not ln.lstrip().startswith("#")]
    if not lines:
        raise ValueError(f"{path} has no dialogue lines")
    return "\n".join(lines)


def parse(reply):
    data = extract_json(reply)
    for label in ("X", "Y"):
        if not isinstance(data.get(label), dict):
            raise ValueError(f"missing scores for script {label}")
        for c in CRITERIA:
            item = data[label].get(c)
            if not isinstance(item, dict) or not isinstance(item.get("score"), int) or not 1 <= item["score"] <= 5:
                raise ValueError(f"script {label}: '{c}' needs a whole-number score from 1 to 5")
    if str(data.get("preferred", "")).strip().upper() not in ("X", "Y", "TIE"):
        raise ValueError("'preferred' must be X, Y or tie")
    return data


def judge(source, x, y, tag, log_dir):
    prompt = fill("rubric", source=source, script_x=x, script_y=y)
    for attempt in (1, 2):
        try:
            reply = llm.call(prompt if attempt == 1 else prompt + "\n\nYour previous reply was not valid. "
                             "Reply with the JSON object only, every score a whole number from 1 to 5.\n",
                             tag if attempt == 1 else tag + "-retry", log_dir, "rubric-calls.jsonl")
            return parse(reply)
        except (ValueError, llm.LLMError) as e:
            if attempt == 2:
                raise SystemExit(f"rubric: the judge failed twice on {tag}: {e}")
            time.sleep(5)


def main():
    ap = argparse.ArgumentParser(description="Judge two scripts against each other, order hidden and swapped.")
    ap.add_argument("source")
    ap.add_argument("script1")
    ap.add_argument("script2")
    ap.add_argument("--names", nargs=2, default=["script-1", "script-2"], metavar=("NAME1", "NAME2"),
                    help="what to call the two scripts in the result (the judge never sees these)")
    ap.add_argument("--out", help="where to write the result (default: rubric.json beside script-2)")
    args = ap.parse_args()

    source = Path(args.source).read_text(encoding="utf-8")
    scripts = [load_script(args.script1), load_script(args.script2)]
    names = args.names
    out = Path(args.out) if args.out else Path(args.script2).with_name("rubric.json")
    log_dir = out.parent

    def shown(p):
        p = Path(p).resolve()
        try:
            return str(p.relative_to(ROOT))
        except ValueError:
            return "/".join(p.parts[-3:])   # the tail of the path only, never a home folder

    # Call 1 shows script 1 as X; call 2 shows script 2 as X.
    orders = [(0, 1), (1, 0)]
    calls = []
    for i, (xi, yi) in enumerate(orders, start=1):
        print(f"rubric: call {i} of 2 ...", flush=True)
        verdict = judge(source, scripts[xi], scripts[yi], f"rubric-{i}", log_dir)
        pref = str(verdict["preferred"]).strip().upper()
        calls.append({
            "call": i, "shown_as_X": names[xi], "shown_as_Y": names[yi],
            "scores": {names[xi]: {c: verdict["X"][c]["score"] for c in CRITERIA},
                       names[yi]: {c: verdict["Y"][c]["score"] for c in CRITERIA}},
            "reasons": {names[xi]: {c: verdict["X"][c].get("why", "") for c in CRITERIA},
                        names[yi]: {c: verdict["Y"][c].get("why", "") for c in CRITERIA}},
            "grounding_errors": {names[xi]: verdict["X"]["grounding"].get("errors", []),
                                 names[yi]: verdict["Y"]["grounding"].get("errors", [])},
            "preferred": {"X": names[xi], "Y": names[yi]}.get(pref, "tie"),
            "why": verdict.get("why", ""),
        })

    mean = {n: {c: sum(k["scores"][n][c] for k in calls) / len(calls) for c in CRITERIA} for n in names}
    for n in names:
        mean[n]["average"] = round(sum(mean[n][c] for c in CRITERIA) / len(CRITERIA), 2)
    slot = {"X": [], "Y": []}
    for k in calls:
        slot["X"].append(sum(k["scores"][k["shown_as_X"]].values()) / len(CRITERIA))
        slot["Y"].append(sum(k["scores"][k["shown_as_Y"]].values()) / len(CRITERIA))
    result = {
        "caveat": CAVEAT,
        "judge": llm.describe(),
        "source": shown(args.source),
        "scripts": {names[0]: shown(args.script1), names[1]: shown(args.script2)},
        "scale": "1 to 5 on each criterion; each number below is the mean of two calls with the order swapped",
        "mean_scores": mean,
        "difference": {c: round(mean[names[1]][c] - mean[names[0]][c], 2) for c in CRITERIA + ["average"]},
        "difference_is": f"{names[1]} minus {names[0]}",
        "preferred_by_call": [k["preferred"] for k in calls],
        "calls_agree_on_preference": len({k["preferred"] for k in calls}) == 1,
        "mean_score_by_position": {"shown_first_as_X": round(sum(slot["X"]) / 2, 2),
                                   "shown_second_as_Y": round(sum(slot["Y"]) / 2, 2)},
        "calls": calls,
    }
    write_json(out, result)

    width = max(len(n) for n in names) + 2
    print(f"\n{'':28}" + "".join(f"{n:>{width}}" for n in names))
    for c in CRITERIA:
        print(f"{CRITERIA_LABELS[c]:28}" + "".join(f"{mean[n][c]:>{width}.1f}" for n in names))
    print(f"{'average':28}" + "".join(f"{mean[n]['average']:>{width}.2f}" for n in names))
    print(f"preferred, call by call: {', '.join(result['preferred_by_call'])}")
    print(f"\n{CAVEAT}")
    print(f"rubric: wrote {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
