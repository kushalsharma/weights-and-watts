#!/bin/bash
# Qwen Code on Qwen4 (the box's Strata) in work/$WORK (default infected-hands), first prompt from a file
# (default prompts/01-polish.txt). CONTINUE=1 resumes that folder's last conversation.
A=$(cd "$(dirname "$0")" && pwd); P=$(cd "$(dirname "${1:-$A/prompts/01-polish.txt}")" && pwd)/$(basename "${1:-01-polish.txt}")
N=$(basename "$P" .txt); [ -f "$P" ] || { echo "no prompt file $P"; exit 1; }
cd "$A/work/${WORK:-infected-hands}" && date +%s > "$A/logs/$N.start"
exec qwen --auth-type openai --openai-base-url http://<your-box>:8001/v1 --openai-api-key local -m qwen4-35b-a3b \
  ${CONTINUE:+--continue} --approval-mode yolo --json-file "$A/logs/$N.jsonl" --openai-logging --openai-logging-dir "$A/logs/$N-api" \
  -i "$(cat "$P")"
