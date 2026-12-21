"""Added by Moncef Abad, 2026: the server-rendered pre-run warning must match the browser's.

The page renders the default warning in HTML (no layout shift on load) and JavaScript later
re-renders it from static/js/prerun.js. This runs the real JavaScript and compares.
"""

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from simulator.main import app
from simulator.prerun import prerun_checks

ROOT = Path(__file__).resolve().parents[2]
CASES = [
    (100, 10000, 100, 100000),  # defaults: BUYs from the first day are over the cap
    (66, 10000, 100, 100000),  # fits at the start, rejected after a rise
    (50, 10000, 100, 100000),  # comfortable: no card
    (120, 100000, 100, 10000),  # more than starting cash
    (100, 10000, 150, 100000),
    (7, 3333, 47.5, 100000),
    (1, 90, 100, 50),
]

JS = """
import { prerunChecks } from "%s/simulator/static/js/prerun.js";
const cases = %s;
const out = cases.map(([q, cap, start, cash]) => {
  const r = prerunChecks({ alphabot_trade_qty: q, riskguard_max_pos_size: cap, sim_initial_price: start, sim_initial_cash: cash });
  return { cards: r.cards.map((c) => ({ kind: c.kind, title: c.title, body: c.body, fixes: c.fixes.map((f) => f.label), maths: c.maths || "" })), warnings: r.warnings };
});
console.log(JSON.stringify(out));
"""


@pytest.mark.skipif(shutil.which("node") is None, reason="node is not installed")
def test_python_matches_javascript() -> None:
    js = subprocess.run(
        ["node", "--input-type=module", "-e", JS % (ROOT, json.dumps(CASES))],
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    expected = json.loads(js)
    for case, want in zip(CASES, expected, strict=True):
        assert prerun_checks(*case) == want, case


def test_default_page_ships_the_warning_in_html() -> None:
    html = TestClient(app).get("/").text
    block = re.search(r'<div id="prerun".*?</div>\s*</div>', html, re.DOTALL)
    assert block and "BUYs above $100.00 will be rejected" in block.group(0)
    assert 'data-state="warning"' in html
    assert "Set quantity to 66" in html and "Raise cap to $15,000" in html
