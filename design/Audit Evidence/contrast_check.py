"""Contrast check for the redesign tokens (WCAG 2.1 relative luminance).

Usage: python3 contrast_check.py out.json [--all]

Added by Moncef Abad, 2026.
"""

import json
import re
import sys
from pathlib import Path


def load_tokens() -> dict[str, tuple[str, str]]:
    """Read light and dark colour tokens straight from simulator/static/css/tokens.css."""
    css = (
        Path(__file__).resolve().parents[2] / "simulator/static/css/tokens.css"
    ).read_text()
    light_block = (
        "--bg-canvas" + css.split(":root {\n  --bg-canvas", 1)[1].split("}", 1)[0]
    )
    dark_block = css.split(':root[data-theme="dark"] {', 1)[1].split("}", 1)[0]
    grab = lambda blk: dict(re.findall(r"--([a-z-]+):\s*(#[0-9A-Fa-f]{6});", blk))
    lt, dk = grab(light_block), grab(dark_block)
    return {k.replace("-", "/", 1): (lt[k], dk[k]) for k in lt if k in dk}


T = load_tokens()  # name: (light, dark)

STATES = ["executed", "rejected", "unavailable", "error", "signal"]
SURFACES = ["bg/canvas", "bg/surface", "bg/subtle", "bg/plot", "bg/selected"]


def luminance(hex_colour: str) -> float:
    """Return WCAG relative luminance for a #RRGGBB colour."""
    h = hex_colour.lstrip("#")
    channels = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    linear = [
        c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels
    ]
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]


def ratio(a: str, b: str) -> float:
    """Return the WCAG contrast ratio between two colours."""
    hi, lo = sorted([luminance(a), luminance(b)], reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def pairs() -> list[tuple[str, str, float, str]]:
    """Every foreground/background pair the UI uses, with its threshold."""
    out: list[tuple[str, str, float, str]] = []
    for fg in ["text/primary", "text/secondary"]:
        out += [(fg, bg, 4.5, "text") for bg in SURFACES]
    out += [
        ("text/inverse", "action/primary", 4.5, "text"),
        (
            "text/disabled",
            "bg/surface",
            3,
            "disabled text (exempt from WCAG, kept legible)",
        ),
        ("border/strong", "bg/surface", 3, "UI boundary (inputs)"),
        ("border/strong", "bg/subtle", 3, "UI boundary (inputs)"),
        ("focus/ring", "bg/surface", 3, "focus indicator"),
        ("focus/ring", "bg/subtle", 3, "focus indicator"),
    ]
    for s in STATES:
        for bg in ["bg/surface", "bg/subtle", "bg/selected", f"state/{s}-bg"]:
            out.append((f"state/{s}", bg, 4.5, "text + glyph"))
        out.append((f"state/{s}", "bg/plot", 3, "chart marker"))
        out.append(("text/primary", f"state/{s}-bg", 4.5, "text on tint"))
        out.append(("text/secondary", f"state/{s}-bg", 4.5, "secondary text on tint"))
    out += [
        (c, "bg/plot", 3, "chart line")
        for c in ["chart/price", "chart/sma-short", "chart/sma-long", "chart/limit"]
    ]
    return out


def main() -> int:
    """Compute all pairs, write JSON, print failures (or everything with --all)."""
    rows = []
    for fg, bg, req, kind in pairs():
        light, dark = ratio(T[fg][0], T[bg][0]), ratio(T[fg][1], T[bg][1])
        ok = light >= req and dark >= req
        rows.append(
            {
                "fg": fg,
                "bg": bg,
                "kind": kind,
                "required": req,
                "light": round(light, 2),
                "dark": round(dark, 2),
                "pass": ok,
            }
        )
        if not ok or "--all" in sys.argv:
            print(
                "PASS" if ok else "FAIL",
                fg,
                "on",
                bg,
                round(light, 2),
                round(dark, 2),
                "need",
                req,
            )
    Path(sys.argv[1]).write_text(json.dumps({"tokens": T, "pairs": rows}, indent=1))
    fails = sum(not r["pass"] for r in rows)
    print(
        len(rows),
        "pairs,",
        fails,
        "fail; min light",
        min(r["light"] for r in rows),
        "min dark",
        min(r["dark"] for r in rows),
    )
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
