#!/bin/bash
# One Qwen Code job for run 08: a fresh folder work/<test> (the fixture's .qwen settings and skill copied in), the
# prompt from prompts/<test>.txt, approval mode yolo, Qwen4 on the box's Strata (elastic card memory).
# Every event goes to logs/<test>.jsonl and every API call to logs/<test>-api/. RUN=name keeps a repeat apart.
A=$(cd "$(dirname "$0")" && pwd); T=$1; N=$T${RUN:+-$RUN}
W=$A/work/$N; mkdir -p "$W" "$A/logs"
[ -d "$A/fixtures/$T" ] && cp -R "$A/fixtures/$T/." "$W/"
cd "$W" && date +%s > "$A/logs/$N.start"
exec qwen --auth-type openai --openai-base-url http://<your-box>:8001/v1 --openai-api-key local -m qwen4-35b-a3b \
  --approval-mode yolo --json-file "$A/logs/$N.jsonl" --openai-logging --openai-logging-dir "$A/logs/$N-api" \
  -i "$(cat "$A/prompts/$T.txt")"
