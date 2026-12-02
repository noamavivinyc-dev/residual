"""Local, allowlisted .env settings. Never evaluate shell expressions."""
import os
from pathlib import Path
KEYS = ('ANTHROPIC_API_KEY', 'ANTHROPIC_MODEL', 'TAVILY_API_KEY', 'FLASHPOINT_ACCESS_TOKEN',
        'WALLET_ADDRESS', 'WALLET_PRIVATE_KEY', 'FLASHPOINT_MAX_USDC')
SHELL_KEYS = {key for key in KEYS if os.environ.get(key)}

def load_env(path=None):
    path = path or Path(__file__).parent / '.env'
    values = {}
    if path.exists():
        for line in path.read_text().splitlines():
            key, sep, value = line.strip().partition('=')
            if sep and key in KEYS:
                values[key] = value.strip().strip('\"\'')
    for key in KEYS:
        if key not in SHELL_KEYS:
            if values.get(key): os.environ[key] = values[key]
            else: os.environ.pop(key, None)
