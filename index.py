"""Vercel entrypoint for the online demo.

Added by Moncef Abad, 2026. The online demo runs all three agents in one
process; A2A messages are unchanged, only the network hop is replaced.
Locally, run the three services as before (see README).
"""

import os

os.environ.setdefault("DEMO_MODE", "1")
os.environ.setdefault("DEMO_MAX_DAYS", "500")

from simulator.main import app

__all__ = ["app"]
