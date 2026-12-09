#!/bin/bash
# Claude Code on Claude Sonnet 5.5 in ~/agent-runs/infected-sonnet (outside the project, so no project settings,
# CLAUDE.md or memory reach it), no MCP servers, no Chrome, all tools allowed.
#   ./start-sonnet.sh 1   first prompt (prompts/01-polish.txt), the folder holding only script.md
#   ./start-sonnet.sh 2   copies in the skills and character designs, then continues the same conversation with prompts/02-film.txt
A=$(cd "$(dirname "$0")" && pwd); X=$HOME/agent-runs/infected-sonnet; cd "$X" || exit 1
case "$1" in
  1) P=$A/prompts/01-polish.txt; C="" ;;
  2) P=$A/prompts/02-film.txt; C="--continue"; cp -R "$A/sonnet-kit/.claude" "$X/"; cp -R "$A/work/infected-hands/characters" "$X/" ;;
  *) echo "usage: start-sonnet.sh 1|2"; exit 1 ;;
esac
date +%s > "$A/logs/sonnet-$1.start"
exec claude --model claude-sonnet-5-5 --dangerously-skip-permissions --strict-mcp-config --no-chrome -n "infected-sonnet" $C "$(cat "$P")"
