#!/bin/bash
# One agent test in Qwen Code: a fresh folder work/qwen-code/<test>, the prompt from prompts/<test>.txt,
# approval mode yolo, Qwen4-35B-A3B on the i9's llama-server. The TUI shows as normal; every event also goes to
# logs/qwen-code-<test>.jsonl and every API call to logs/qwen-code-<test>-api/.
A=$(cd "$(dirname "$0")" && pwd); T=$1
# MODEL picks the served model; its runs go to work/qwen-code-<tag>/ and logs/qwen-code-<tag>-<test>*.
M=${MODEL:-qwen4-35b-a3b}; TAG=$([ "$M" = qwen4-35b-a3b ] && echo "" || echo "-${M//./}")
W=$A/work/qwen-code$TAG/$T; mkdir -p "$W" "$A/logs"
[ -d "$A/fixtures/$T" ] && cp -R "$A/fixtures/$T/." "$W/"
cd "$W" && date +%s > "$A/logs/qwen-code$TAG-$T.start"
exec qwen --auth-type openai --openai-base-url http://127.0.0.1:8001/v1 --openai-api-key local -m "$M" \
  --approval-mode yolo --json-file "$A/logs/qwen-code$TAG-$T.jsonl" --openai-logging --openai-logging-dir "$A/logs/qwen-code$TAG-$T-api" \
  -i "$(cat "$A/prompts/$T.txt")"
