"""The one place a model is called.

Default: Claude Code's headless mode (`claude -p`), prompt on stdin. That uses
the subscription the machine is signed in with and needs no key.

To use anything else, set PODCAST_LLM_CMD to a command that reads the prompt on
stdin and prints the reply on stdout, for example:

    PODCAST_LLM_CMD="ollama run qwen3:32b" python3 chain/chain.py ...

Every call is logged to <log_dir>/calls.jsonl, and the prompt and reply are
kept in <log_dir>/raw/.
"""

import json
import os
import shlex
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

SYSTEM = ("You are one stage of a script-writing pipeline. Each message is one complete task with all "
          "the material it needs. Reply with exactly the output the task asks for and nothing else: "
          "no preamble, no commentary, no code fences.")

TIMEOUT_SECONDS = 1500


class LLMError(RuntimeError):
    pass


def _claude_path():
    local = Path.home() / ".local" / "bin" / "claude"
    if local.exists():
        return str(local)
    found = shutil.which("claude")
    if not found:
        raise LLMError("no `claude` command found; install Claude Code or set PODCAST_LLM_CMD")
    return found


def command():
    """Return (argv, is_default)."""
    custom = os.environ.get("PODCAST_LLM_CMD", "").strip()
    if custom:
        return shlex.split(custom), False
    # No tools, no project instructions, no memory, nothing saved: a plain text-in, text-out call.
    return [_claude_path(), "-p", "--tools", "", "--safe-mode", "--strict-mcp-config",
            "--no-session-persistence", "--output-format", "json", "--system-prompt", SYSTEM], True


def describe():
    argv, is_default = command()
    # Only the program's name: a full command line could carry a home folder or a key.
    return "claude -p (Claude Code headless, default)" if is_default else "PODCAST_LLM_CMD: " + Path(argv[0]).name


def call(prompt, tag, log_dir=None, log_name="calls.jsonl"):
    """Send one prompt, return the reply text."""
    argv, is_default = command()
    started = time.time()
    record = {"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "tag": tag, "prompt_chars": len(prompt)}
    # Run from an empty folder so no project instructions or memory reach the model.
    with tempfile.TemporaryDirectory(prefix="podcast-llm-") as cwd:
        try:
            proc = subprocess.run(argv, input=prompt, capture_output=True, text=True,
                                  timeout=TIMEOUT_SECONDS, cwd=cwd)
        except subprocess.TimeoutExpired:
            record.update(ok=False, seconds=round(time.time() - started, 1), error="timeout")
            _log(log_dir, record, prompt, "", log_name)
            raise LLMError(f"model call '{tag}' timed out after {TIMEOUT_SECONDS}s")
        except OSError as e:
            raise LLMError(f"cannot run the model command: {e}")
    reply, error = proc.stdout, None
    if proc.returncode != 0:
        error = f"exit {proc.returncode}: {(proc.stderr or proc.stdout).strip()[:300]}"
    elif is_default:
        try:
            data = json.loads(proc.stdout)
            reply = data.get("result") or ""
            usage = data.get("usage") or {}
            record["model"] = ", ".join((data.get("modelUsage") or {}).keys())
            record["input_tokens"] = (usage.get("input_tokens", 0) + usage.get("cache_creation_input_tokens", 0)
                                      + usage.get("cache_read_input_tokens", 0))
            record["output_tokens"] = usage.get("output_tokens", 0)
            if data.get("is_error"):
                error = f"model reported an error: {reply[:300]}"
        except ValueError:
            error = "the claude command did not return JSON"
    if not error and not reply.strip():
        error = "empty reply"
    record.update(ok=error is None, seconds=round(time.time() - started, 1), reply_chars=len(reply))
    if error:
        record["error"] = error
    _log(log_dir, record, prompt, reply, log_name)
    if error:
        raise LLMError(f"model call '{tag}' failed: {error}")
    return reply.strip()


def _log(log_dir, record, prompt, reply, log_name="calls.jsonl"):
    if not log_dir:
        return
    log_dir = Path(log_dir)
    raw = log_dir / "raw"
    raw.mkdir(parents=True, exist_ok=True)
    log = log_dir / log_name
    count = sum(1 for _ in log.open(encoding="utf-8")) if log.exists() else 0
    record["call"] = count + 1
    stem = f"{count + 1:03d}-{record['tag']}"
    (raw / f"{stem}.prompt.txt").write_text(prompt, encoding="utf-8")
    (raw / f"{stem}.reply.txt").write_text(reply, encoding="utf-8")
    with log.open("a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")


def calls_made(log_dir):
    log = Path(log_dir) / "calls.jsonl"
    if not log.exists():
        return []
    return [json.loads(line) for line in log.read_text(encoding="utf-8").splitlines() if line.strip()]
