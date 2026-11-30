"""Helpers shared by chain.py, lint.py, adapters.py and rubric.py.

Nothing here calls a model. Word counting, the line format the model writes
dialogue in, and text normalisation live here so every tool agrees on them.
"""

import json
import re
from pathlib import Path

CHAIN_DIR = Path(__file__).resolve().parent
ROOT = CHAIN_DIR.parent

SOUNDS = ("[laugh]", "[sigh]", "[pause]")
ANY_BRACKET_RE = re.compile(r"\[[^\[\]]*\]")

# Sounds a model tends to write that mean one of the three allowed ones.
SOUND_ALIASES = {
    "laugh": "[laugh]", "laughs": "[laugh]", "laughing": "[laugh]", "laughter": "[laugh]",
    "chuckle": "[laugh]", "chuckles": "[laugh]", "chuckling": "[laugh]",
    "sigh": "[sigh]", "sighs": "[sigh]", "sighing": "[sigh]", "exhales": "[sigh]",
    "pause": "[pause]", "pauses": "[pause]", "beat": "[pause]", "short pause": "[pause]",
    "long pause": "[pause]",
}


# ---------- words ----------

def word_list(text):
    """Spoken words in a turn. Bracket sounds are not words. A hyphenated
    number ("forty-five") is one word, as `wc -w` would count it."""
    text = ANY_BRACKET_RE.sub(" ", text)
    return [w for w in re.split(r"[\s—–]+", text) if any(c.isalnum() for c in w)]


def count_words(text):
    return len(word_list(text))


def strip_sounds(text):
    """Remove bracket sounds and tidy the spacing left behind."""
    text = ANY_BRACKET_RE.sub(" ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return re.sub(r"\s+([,.;:!?])", r"\1", text)


def clean_text(text):
    """Tidy one turn of model output without changing what is said."""
    text = text.replace(" ", " ").replace("…", "...")
    text = re.sub(r"\s+", " ", text).strip()

    def fix_sound(m):
        inner = m.group(0)[1:-1].strip().lower()
        return SOUND_ALIASES.get(inner, m.group(0))

    return ANY_BRACKET_RE.sub(fix_sound, text)


def norm_plain(text):
    """Lower case with straight quotes: used for phrase and anchor matching."""
    return (text.replace("’", "'").replace("‘", "'")
            .replace("“", '"').replace("”", '"').lower())


def anchor_span(main_text, anchor):
    """Where the anchor word sits in a main turn: (start, end) or None.
    Whole word, case-insensitive, first occurrence."""
    if not anchor or not isinstance(anchor, str):
        return None
    hay, needle = norm_plain(main_text), norm_plain(anchor.strip())
    if not needle:
        return None
    m = re.search(r"(?<![a-z0-9])" + re.escape(needle) + r"(?![a-z0-9])", hay)
    return (m.start(), m.end()) if m else None


def bc_key(text):
    """A backchannel's wording, for counting repeats: "Mm-hm." == "mm-hm"."""
    return re.sub(r"[^a-z0-9' -]", "", norm_plain(strip_sounds(text))).strip()


# ---------- the dialogue line format ----------
#
#   ## SEGMENT 2
#   A: A main turn.
#   B (on "word"): Mm-hm.        <- backchannel, reacting to the line above
#   B: The next main turn.

SEG_RE = re.compile(r"^\s*#{1,4}\s*SEGMENT\s+(\d+)\b.*$", re.I)
BC_RE = re.compile(
    r"^\s*\**([AB])\**\s*\(\s*on\s+[\"“”'‘’]?(.+?)[\"“”'‘’]?\s*\)\s*:\**\s*(.+?)\s*$")
MAIN_RE = re.compile(r"^\s*\**([AB])\**\s*:\**\s*(.+?)\s*$")


def parse_dialogue(reply, seg_ids, only=None):
    """Parse model output into {segment_id: [turn, ...]}.

    seg_ids: every segment id of the episode. only: the ids this reply must
    contain (default: all of seg_ids). With a single expected id the SEGMENT
    header may be left out. Raises ValueError with a message the model can act on.
    """
    expected = list(only) if only else list(seg_ids)
    out, current, bad = {}, (expected[0] if len(expected) == 1 else None), []
    for raw in reply.splitlines():
        line = raw.strip()
        if not line or line.startswith("```"):
            continue
        m = SEG_RE.match(line)
        if m:
            current = int(m.group(1))
            if current not in expected:
                raise ValueError(f"segment {current} was not asked for (expected {expected})")
            out.setdefault(current, [])
            continue
        if current is None and (BC_RE.match(line) or MAIN_RE.match(line)):
            raise ValueError("dialogue came before any '## SEGMENT n' header; every segment needs its header line")
        m = BC_RE.match(line)
        if m and current is not None:
            out.setdefault(current, []).append({
                "speaker": m.group(1), "text": clean_text(m.group(3)),
                "backchannel": True, "anchor": m.group(2).strip()})
            continue
        m = MAIN_RE.match(line)
        if m and current is not None:
            out.setdefault(current, []).append({
                "speaker": m.group(1), "text": clean_text(m.group(2)),
                "backchannel": False, "anchor": None})
            continue
        bad.append(line[:80])
    if bad:
        raise ValueError("these lines are not dialogue in the required format: " + " | ".join(bad[:5]))
    missing = [s for s in expected if not any(not t["backchannel"] for t in out.get(s, []))]
    if missing:
        raise ValueError(f"no dialogue for segment(s) {missing}; every segment needs a '## SEGMENT n' header and its lines")
    return out


def format_turns(turns, backchannels=True):
    lines = []
    for t in turns:
        if t["backchannel"]:
            if backchannels:
                lines.append(f'{t["speaker"]} (on "{t["anchor"]}"): {t["text"]}')
        else:
            lines.append(f'{t["speaker"]}: {t["text"]}')
    return "\n".join(lines)


def format_script(script, seg_ids, backchannels=True):
    """script: {segment_id: [turns]}. Segment ids may be ints or strings."""
    blocks = []
    for sid in seg_ids:
        turns = script.get(sid) or script.get(str(sid)) or []
        blocks.append(f"## SEGMENT {sid}\n" + format_turns(turns, backchannels))
    return "\n\n".join(blocks)


def main_turns(turns):
    return [t for t in turns if not t["backchannel"]]


def segment_words(turns):
    return sum(count_words(t["text"]) for t in turns if not t["backchannel"])


# ---------- quotes against the source ----------

def norm_quote(text):
    """Normalise for the grounding check: straight quote marks, markdown
    emphasis marks and backticks removed, whitespace collapsed, case folded."""
    text = (text.replace("’", "'").replace("‘", "'")
            .replace("“", '"').replace("”", '"'))
    text = re.sub(r"[*`]", "", text)
    return re.sub(r"\s+", " ", text).strip().casefold()


QUOTE_NORMALISATION = ("quote marks straightened, markdown * and ` removed, "
                       "whitespace collapsed, case ignored")


def quote_in_source(quote, source_norm):
    q = norm_quote(quote or "")
    return bool(q) and q in source_norm


# ---------- files ----------

def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def write_json(path, data):
    Path(path).write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def extract_json(reply):
    """The JSON object in a model reply. Raises ValueError if there is none."""
    text = reply.strip()
    text = re.sub(r"^```[a-zA-Z]*\s*", "", text)
    text = re.sub(r"\s*```\s*$", "", text)
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end <= start:
        raise ValueError("the reply holds no JSON object")
    try:
        data = json.loads(text[start:end + 1])
    except json.JSONDecodeError as e:
        raise ValueError(f"the reply is not valid JSON ({e})")
    if not isinstance(data, dict):
        raise ValueError("the reply must be one JSON object")
    return data
