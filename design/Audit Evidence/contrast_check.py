"""Contrast check for the redesign tokens (WCAG 2.1 relative luminance).

Usage: python3 contrast_check.py out.json [--all]

Added by Moncef Abad, 2026.
"""

import json
import sys
from pathlib import Path

T: dict[str, tuple[str, str]] = {  # name: (light, dark)
    "bg/canvas": ("#F3F5F7", "#090B0F"),
    "bg/surface": ("#FFFFFF", "#0E1116"),
    "bg/subtle": ("#F1F3F5", "#161B22"),
    "bg/plot": ("#F6F7F9", "#151A21"),
    "bg/selected": ("#E7EEF9", "#1A2638"),
    "border/default": ("#DDE1E6", "#262D37"),
    "border/strong": ("#78818D", "#6A7482"),
    "text/primary": ("#14181F", "#E6EAF0"),
    "text/secondary": ("#525B68", "#A3ADBA"),
    "text/disabled": ("#8A929E", "#6B7480"),
    "text/inverse": ("#FFFFFF", "#0E1116"),
    "action/primary": ("#14181F", "#E6EAF0"),
    "focus/ring": ("#1F5FBF", "#6FA8FF"),
    "state/executed": ("#1F5FBF", "#6FA8FF"),
    "state/rejected": ("#B54708", "#F59E5B"),
    "state/unavailable": ("#5B6472", "#9AA4B2"),
    "state/error": ("#B4235A", "#F27AA6"),
    "state/signal": ("#3D6B73", "#86B7BF"),
    "state/executed-bg": ("#EAF1FC", "#13213A"),
    "state/rejected-bg": ("#FDF1E7", "#2C1B0E"),
    "state/unavailable-bg": ("#EFF1F4", "#1C2129"),
    "state/error-bg": ("#FBEBF1", "#2C1420"),
    "state/signal-bg": ("#E9F2F3", "#13252A"),
    "chart/price": ("#14181F", "#E6EAF0"),
    "chart/sma-short": ("#6D45C7", "#B39DF2"),
    "chart/sma-long": ("#7A6400", "#D9C066"),
    "chart/grid": ("#E3E7EC", "#232A33"),
    "chart/limit": ("#B54708", "#F59E5B"),
}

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
