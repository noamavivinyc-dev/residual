#!/bin/bash
set -e
cd "$(dirname "$0")"
if ! command -v python3 >/dev/null; then echo 'Python 3.10 or newer is required.'; read -r -p 'Press Enter to exit.'; exit 1; fi
printf '\nSideways / Discovery Studio\nOpen http://127.0.0.1:8765 in your browser.\nPress Ctrl+C to stop.\n\n'
python3 server.py
