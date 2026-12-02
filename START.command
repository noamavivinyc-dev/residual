#!/bin/bash
set -e
cd "$(dirname "$0")"
PYTHON=python3
if [ -x .venv/bin/python ]; then PYTHON=.venv/bin/python; fi
PORT="${PORT:-8765}"
printf '\nSideways / The Missing Edition\nhttp://127.0.0.1:%s\nPress Ctrl+C to stop.\n\n' "$PORT"
open "http://127.0.0.1:$PORT"
exec "$PYTHON" server.py
