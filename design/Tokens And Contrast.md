# Tokens And Contrast

Colour tokens for the redesign (Figma variables, collection **Color**, modes Light and Dark), plus a WCAG 2.1 contrast check of every pair the UI uses.

Method: the WCAG relative-luminance formula on each pair's hex values, computed in Python. The script is `Audit Evidence/contrast_check.py`. Run it with `python3 contrast_check.py out.json --all`.

Thresholds:
- 4.5:1 for text, and for glyphs used as text.
- 3:1 for input boundaries, focus indicators, chart lines and chart markers (SC 1.4.11).

Exempt: disabled controls (always shown with a visible reason) and decorative gridlines.

Meaning never depends on colour alone. Every day state has its own glyph and label (see `Decision State Model.md`).

## Tokens

| Token | Light | Dark |
|---|---|---|
| `bg/canvas` | `#F3F5F7` | `#090B0F` |
| `bg/surface` | `#FFFFFF` | `#0E1116` |
| `bg/subtle` | `#F1F3F5` | `#161B22` |
| `bg/plot` | `#F6F7F9` | `#151A21` |
| `bg/selected` | `#E7EEF9` | `#1A2638` |
| `border/default` | `#DDE1E6` | `#262D37` |
| `border/strong` | `#78818D` | `#6A7482` |
| `text/primary` | `#14181F` | `#E6EAF0` |
| `text/secondary` | `#525B68` | `#A3ADBA` |
| `text/disabled` | `#8A929E` | `#6B7480` |
| `text/inverse` | `#FFFFFF` | `#0E1116` |
| `action/primary` | `#14181F` | `#E6EAF0` |
| `focus/ring` | `#1F5FBF` | `#6FA8FF` |
| `state/executed` | `#1F5FBF` | `#6FA8FF` |
| `state/rejected` | `#B54708` | `#F59E5B` |
| `state/unavailable` | `#5B6472` | `#9AA4B2` |
| `state/error` | `#B4235A` | `#F27AA6` |
| `state/signal` | `#3D6B73` | `#86B7BF` |
| `state/executed-bg` | `#EAF1FC` | `#13213A` |
| `state/rejected-bg` | `#FDF1E7` | `#2C1B0E` |
| `state/unavailable-bg` | `#EFF1F4` | `#1C2129` |
| `state/error-bg` | `#FBEBF1` | `#2C1420` |
| `state/signal-bg` | `#E9F2F3` | `#13252A` |
| `chart/price` | `#14181F` | `#E6EAF0` |
| `chart/sma-short` | `#6D45C7` | `#B39DF2` |
| `chart/sma-long` | `#7A6400` | `#D9C066` |
| `chart/grid` | `#E3E7EC` | `#232A33` |
| `chart/limit` | `#B54708` | `#F59E5B` |

## Contrast: 54 pairs, all pass

Lowest: 3.55:1 light, 3.65:1 dark (input border on the settings panel; needs 3:1).

| Foreground | Background | Use | Needs | Light | Dark | Result |
|---|---|---|---|---|---|---|
| `text/primary` | `bg/canvas` | text | 4.5:1 | 16.28:1 | 16.31:1 | Pass |
| `text/primary` | `bg/surface` | text | 4.5:1 | 17.79:1 | 15.66:1 | Pass |
| `text/primary` | `bg/subtle` | text | 4.5:1 | 16.0:1 | 14.33:1 | Pass |
| `text/primary` | `bg/plot` | text | 4.5:1 | 16.6:1 | 14.47:1 | Pass |
| `text/primary` | `bg/selected` | text | 4.5:1 | 15.25:1 | 12.62:1 | Pass |
| `text/secondary` | `bg/canvas` | text | 4.5:1 | 6.29:1 | 8.67:1 | Pass |
| `text/secondary` | `bg/surface` | text | 4.5:1 | 6.87:1 | 8.32:1 | Pass |
| `text/secondary` | `bg/subtle` | text | 4.5:1 | 6.18:1 | 7.61:1 | Pass |
| `text/secondary` | `bg/plot` | text | 4.5:1 | 6.41:1 | 7.69:1 | Pass |
| `text/secondary` | `bg/selected` | text | 4.5:1 | 5.89:1 | 6.71:1 | Pass |
| `text/inverse` | `action/primary` | text | 4.5:1 | 17.79:1 | 15.66:1 | Pass |
| `border/strong` | `bg/surface` | UI boundary (inputs) | 3:1 | 3.94:1 | 3.99:1 | Pass |
| `border/strong` | `bg/subtle` | UI boundary (inputs) | 3:1 | 3.55:1 | 3.65:1 | Pass |
| `focus/ring` | `bg/surface` | focus indicator | 3:1 | 6.09:1 | 7.85:1 | Pass |
| `focus/ring` | `bg/subtle` | focus indicator | 3:1 | 5.48:1 | 7.18:1 | Pass |
| `state/executed` | `bg/surface` | text + glyph | 4.5:1 | 6.09:1 | 7.85:1 | Pass |
| `state/executed` | `bg/subtle` | text + glyph | 4.5:1 | 5.48:1 | 7.18:1 | Pass |
| `state/executed` | `bg/selected` | text + glyph | 4.5:1 | 5.22:1 | 6.33:1 | Pass |
| `state/executed` | `state/executed-bg` | text + glyph | 4.5:1 | 5.36:1 | 6.68:1 | Pass |
| `state/executed` | `bg/plot` | chart marker | 3:1 | 5.68:1 | 7.26:1 | Pass |
| `text/primary` | `state/executed-bg` | text on tint | 4.5:1 | 15.66:1 | 13.31:1 | Pass |
| `state/rejected` | `bg/surface` | text + glyph | 4.5:1 | 5.43:1 | 8.94:1 | Pass |
| `state/rejected` | `bg/subtle` | text + glyph | 4.5:1 | 4.88:1 | 8.17:1 | Pass |
| `state/rejected` | `bg/selected` | text + glyph | 4.5:1 | 4.65:1 | 7.2:1 | Pass |
| `state/rejected` | `state/rejected-bg` | text + glyph | 4.5:1 | 4.89:1 | 7.81:1 | Pass |
| `state/rejected` | `bg/plot` | chart marker | 3:1 | 5.06:1 | 8.26:1 | Pass |
| `text/primary` | `state/rejected-bg` | text on tint | 4.5:1 | 16.03:1 | 13.69:1 | Pass |
| `state/unavailable` | `bg/surface` | text + glyph | 4.5:1 | 5.98:1 | 7.5:1 | Pass |
| `state/unavailable` | `bg/subtle` | text + glyph | 4.5:1 | 5.38:1 | 6.86:1 | Pass |
| `state/unavailable` | `bg/selected` | text + glyph | 4.5:1 | 5.13:1 | 6.04:1 | Pass |
| `state/unavailable` | `state/unavailable-bg` | text + glyph | 4.5:1 | 5.29:1 | 6.41:1 | Pass |
| `state/unavailable` | `bg/plot` | chart marker | 3:1 | 5.58:1 | 6.93:1 | Pass |
| `text/primary` | `state/unavailable-bg` | text on tint | 4.5:1 | 15.73:1 | 13.39:1 | Pass |
| `state/error` | `bg/surface` | text + glyph | 4.5:1 | 6.31:1 | 7.3:1 | Pass |
| `state/error` | `bg/subtle` | text + glyph | 4.5:1 | 5.67:1 | 6.68:1 | Pass |
| `state/error` | `bg/selected` | text + glyph | 4.5:1 | 5.41:1 | 5.88:1 | Pass |
| `state/error` | `state/error-bg` | text + glyph | 4.5:1 | 5.48:1 | 6.6:1 | Pass |
| `state/error` | `bg/plot` | chart marker | 3:1 | 5.89:1 | 6.75:1 | Pass |
| `text/primary` | `state/error-bg` | text on tint | 4.5:1 | 15.47:1 | 14.16:1 | Pass |
| `state/signal` | `bg/surface` | text + glyph | 4.5:1 | 5.92:1 | 8.59:1 | Pass |
| `state/signal` | `bg/subtle` | text + glyph | 4.5:1 | 5.32:1 | 7.86:1 | Pass |
| `state/signal` | `bg/selected` | text + glyph | 4.5:1 | 5.07:1 | 6.92:1 | Pass |
| `state/signal` | `state/signal-bg` | text + glyph | 4.5:1 | 5.2:1 | 7.2:1 | Pass |
| `state/signal` | `bg/plot` | chart marker | 3:1 | 5.52:1 | 7.94:1 | Pass |
| `text/primary` | `state/signal-bg` | text on tint | 4.5:1 | 15.64:1 | 13.12:1 | Pass |
| `chart/price` | `bg/plot` | chart line | 3:1 | 16.6:1 | 14.47:1 | Pass |
| `chart/sma-short` | `bg/plot` | chart line | 3:1 | 5.89:1 | 7.51:1 | Pass |
| `chart/sma-long` | `bg/plot` | chart line | 3:1 | 5.37:1 | 9.72:1 | Pass |
| `chart/limit` | `bg/plot` | chart line | 3:1 | 5.06:1 | 8.26:1 | Pass |
| `text/secondary` | `state/executed-bg` | secondary text on tint | 4.5:1 | 6.05:1 | 7.08:1 | Pass |
| `text/secondary` | `state/rejected-bg` | secondary text on tint | 4.5:1 | 6.19:1 | 7.28:1 | Pass |
| `text/secondary` | `state/unavailable-bg` | secondary text on tint | 4.5:1 | 6.07:1 | 7.12:1 | Pass |
| `text/secondary` | `state/error-bg` | secondary text on tint | 4.5:1 | 5.98:1 | 7.53:1 | Pass |
| `text/secondary` | `state/signal-bg` | secondary text on tint | 4.5:1 | 6.04:1 | 6.97:1 | Pass |

## Change during the check

`border/strong` started at `#8A939F` / `#5C6673` and failed on `bg/subtle` (2.79:1 / 2.97:1). It was darkened to `#78818D` / `#6A7482`.

## Type

- **UI text:** Inter. Display 20/28, Title 16/24, Heading 14/20, Body 13/20, Caption 12/16, Micro 11/14.
- **Figures:** IBM Plex Mono for every price, quantity, percentage and day (Figure L 18/24, Figure 13/20, Figure S 12/16).
  - The Figma plugin API can't switch on OpenType `tnum`, so a monospaced figure font is used; it is tabular by design.
  - In code, figures use the same font (fallback `ui-monospace`), and any figure set in Inter gets `font-variant-numeric: tabular-nums`.
- Both fonts are free Google Fonts (SIL OFL).

## Spacing and radius

- **Spacing:** 4, 8, 12, 16, 20, 24, 32, 40 (`space/1` to `space/10`).
- **Radius:** 4, 6, 8, pill (`radius/sm`, `md`, `lg`, `pill`).

## 2026-12 visual pass

Neutrals were retuned (`bg/canvas`, `bg/surface`, `bg/subtle`, `bg/plot`, `bg/selected`, borders, text), shadows and radii added; the state and chart colours are unchanged. `design/Audit Evidence/contrast_check.py` now reads `simulator/static/css/tokens.css` directly, so the numbers cannot drift from the tokens. Run `python3 "design/Audit Evidence/contrast_check.py" out.json --all`.

Result: 55 pairs, 0 failures in light and dark (lowest 3.14:1 light, 3.75:1 dark, both for 3:1 UI boundaries and graphics; all text pairs are at least 4.5:1). Target sizes (WCAG 2.2 SC 2.5.8, 24 px minimum; this UI aims for 44 px or more on touch) are measured by the browser sweep in `Visual Pass QA.json`.
