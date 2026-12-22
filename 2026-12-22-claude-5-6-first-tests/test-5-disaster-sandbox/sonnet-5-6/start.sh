#!/usr/bin/env bash
# Starts the sandbox and opens it in Chrome.
cd "$(dirname "$(readlink -f "$0")")"
exec node server.mjs "$@"
