#!/bin/bash
# One agent test in Qwen Code: a fresh folder work/qwen-code/<test>, the prompt from prompts/<test>.txt,
# approval mode yolo, Qwen4-35B-A3B on the box's llama-server. The TUI shows as normal; every event also goes to
# logs/qwen-code-<test>.jsonl and every API call to logs/qwen-code-<test>-api/.
A=$(cd "$(dirname "$0")" && pwd); T=$1
# RUN=name keeps a repeat run apart: folder and logs get "-<name>" after the test name; the prompt stays prompts/<test>.txt.
N=$T${RUN:+-$RUN}
# MODEL picks the served model; its runs go to work/qwen-code-<tag>/ and logs/qwen-code-<tag>-<test>*.
M=${MODEL:-qwen4-35b-a3b}; TAG=$([ "$M" = qwen4-35b-a3b ] && echo "" || echo "-${M//./}")
W=$A/work/qwen-code$TAG/$N; mkdir -p "$W" "$A/logs"
[ -d "$A/fixtures/$T" ] && cp -R "$A/fixtures/$T/." "$W/"
cd "$W" && date +%s > "$A/logs/qwen-code$TAG-$N.start"
exec qwen --auth-type openai --openai-base-url http://<your-box>:8001/v1 --openai-api-key local -m "$M" \
  --approval-mode yolo --json-file "$A/logs/qwen-code$TAG-$N.jsonl" --openai-logging --openai-logging-dir "$A/logs/qwen-code$TAG-$N-api" \
  -i "$(cat "$A/prompts/$T.txt")"
