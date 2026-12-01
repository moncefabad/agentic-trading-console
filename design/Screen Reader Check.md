# Screen Reader Check

**Result (2026-12-01): Run by Moncef, all steps passed.** VoiceOver on the preview deployment `nol0ymz21`.

A 10-minute VoiceOver pass over the redesigned simulator. It checks that the decision chain can be followed without seeing the screen: setup, the pre-run warning, run progress, the timeline, trade detail and an outage.

The expected text below comes from the running app (captured from the live region and the accessible names on 2026-12-01). VoiceOver adds role and position words ("button", "selected", "3 of 41"), and its exact phrasing varies by version. Judge the **content and the order**, not the exact wording.

## Setup

- **Where:** the preview URL (sign in to Vercel first). It is the online demo, so the outage field is in Advanced.
- **Browser:** Safari, which pairs best with VoiceOver. Window at least 1280 wide for steps 1–6. Step 7 is optional at 390.
- **VoiceOver:** Cmd+F5 to turn it on. VO = Control+Option.
  - VO+Right/Left: next or previous item.
  - VO+Space: activate.
  - VO+U: rotor (headings, form controls, landmarks).
  - Tab and Shift+Tab move between controls.
  - Arrow keys work inside the timeline list and the tabs.
- **Rate limit:** the demo allows 3 runs a minute. The checklist uses 3 runs. If you see "Too many runs", wait a minute.
- **Theme:** run it once in System. A dark-mode pass is optional; it shouldn't change anything announced.

For each step, mark ✓ (as expected), ✗ (wrong or missing) or ? (unclear), and note what VoiceOver actually said.

## 1. Page and setup (1 minute)

| Do | Expect | ✓/✗/? | Notes |
|---|---|---|---|
| Load the page; VO+U → Headings | An h1 "Agentic Trading Simulator", then "Run setup" | | |
| VO+U → Landmarks | Banner, "Run setup" (complementary), main, content info (footer) | | |
| Tab to **Short SMA** | "Short SMA, 5 days", then its help: "Days in the fast average. A BUY signal fires when it crosses above the slow one." | | |
| Tab to **Trade quantity** | The value "100", then the warning help: "Check: 100 × $100.00 = $10,000, already at the cap." | | |

## 2. Pre-run warning and fix (2 minutes)

| Do | Expect | ✓/✗/? | Notes |
|---|---|---|---|
| Move to the warning card above Run | "Most BUYs will be rejected. With 100 shares and a $10,000 cap, any BUY above $100.00 is over the cap. The price starts at $100.00." | | |
| Continue | Buttons "Set quantity to 66", "Raise cap to $15,000", "Run anyway", then the maths: "Set quantity to 66: 66 × $151.50 = $9,999, room for a 50% rise." | | |
| Activate **Set quantity to 66** | Announced once: "Quantity set to 66. 66 × $151.50 = $9,999. BUYs fit the $10,000 cap up to $151.51." Focus moves to Run. | | |
| Activate **Undo** on the card | "Undone." Quantity is back to 100 | | |
| Type 0 in Trade quantity, then Tab away | The field's help changes to "Trade quantity must be a whole number of 1 or more." and Run says "Fix 1 setting to run" (dimmed) | | |
| Set quantity back to 100 | Run reads "Run simulation" again | | |

## 3. Run progress (1 minute)

Settings: Days **500**, Seed **1234**, quantity 100. Activate **Run simulation**.

| Do | Expect | ✓/✗/? | Notes |
|---|---|---|---|
| Listen without moving | "Run started." | | |
| | Then about every 10%, no more often: "Day 50 of 500. 2 trades, 0 rejected." … "Day 200 of 500. 9 trades, 1 rejected." … "Day 500 of 500. 9 trades, 7 rejected." | | |
| | Not a flood: no announcement per day, and progress doesn't interrupt itself | | |
| At the end | "Completed · 500 days · 9 trades, 7 rejected by RiskGuard. Finding: from day 124 the position stayed open. All 7 SELL signals were over the $10,000 cap." | | |

The run takes a few seconds, so some progress messages may be skipped if VoiceOver is still speaking. That's acceptable. A message that cuts off the final summary is not.

## 4. Results and the finding (1 minute)

| Do | Expect | ✓/✗/? | Notes |
|---|---|---|---|
| Move to the status banner | The same summary, then a button "Show day 124" | | |
| Continue | Stat tiles read as label then value: "Trades executed 9", "Rejected by RiskGuard 7", "No risk review 0", "Portfolio (simulated) $98,817" | | |
| Move to the price chart | One summary, not a pile of SVG parts: "Price chart for 500 simulated days: 9 trades, 7 rejected by RiskGuard, 0 with no risk review. Switch to the table view for exact values." | | |
| Activate **Show day 124** | Focus lands on the day 124 row in the timeline and it's read out (Sold or Bought, with price) | | |

## 5. Timeline navigation (2 minutes)

| Do | Expect | ✓/✗/? | Notes |
|---|---|---|---|
| Tab into the **Decisions** list | A list box labelled "Decisions" | | |
| Arrow to the first item | "Days 1–29 · Warming up · 29 days, collapsed. Enter shows them." | | |
| Down arrow | "Days 30–37 · No signal · 8 days, collapsed. Enter shows them." | | |
| Down arrow | "Day 38, Bought 100 @ $98.42, RiskGuard approved: 3 of 3 rules passed., cash −$9,842" (the state is said once, not twice) | | |
| Enter on a collapsed group | Its days appear, focus stays on the group, and it now says "expanded. Enter hides them." | | |
| Home / End | First / last item | | |
| Tab back to the filter chips | "All, 500 days", "Trades, 9 days", "Rejected, 7 days", "Signals, 6 days", "Problems, 0 days" (dimmed / unavailable) | | |
| Activate **Rejected, 7 days** | Now pressed; the list has only rejected days. Day 177: "Rejected · Max trade size, SELL 100 @ $107.13 = $10,713 · cap $10,000 · over by $713 (7.1%). Position stays open., value $10,713" | | |

## 6. Trade detail (2 minutes)

| Do | Expect | ✓/✗/? | Notes |
|---|---|---|---|
| Enter on day 177 | Focus moves to the heading "Day 177 · SELL 100 TECH (synthetic) @ $107.13" | | |
| VO+U → Headings | Signal, Proposal, Risk review, Execution, Portfolio, in that order | | |
| Read **Risk review** | "Passed: Enough shares, needs 100 shares, holds 100", then "Failed: Max trade size, limit $10,000, actual $10,713, Over by $713 (7.1%)" | | |
| Read **Portfolio** | A table, "Portfolio now and if the trade had executed", with column headers Current, Change, If executed (didn't happen) read for each cell | | |
| Tab to the tabs; Right arrow | "A2A messages" selected; the request and response JSON are each a single labelled block ("Request JSON", "Response JSON") | | |
| Right arrow | "Raw JSON" selected | | |
| Find **Next ›** and activate it | The next day in the list opens and its heading is read | | |
| Press **Esc** | Back to the timeline, focus on the row you opened | | |

## 7. Outage (1 minute)

Open Advanced (in setup, or via **Edit settings**). Set "Simulate a RiskGuard outage from day" to **88**, keep seed 1234 and 500 days, and run.

| Do | Expect | ✓/✗/? | Notes |
|---|---|---|---|
| At the end | "Completed with errors · 9 days had no risk review. RiskGuard didn't respond from day 97. 9 proposals were never reviewed, so nothing was executed for them. Run again with the same seed." | | |
| | No internal address (no "127.0.0.1", no port) anywhere | | |
| | The word "rejected" is **not** used for these days | | |
| Activate **Show affected days** | Focus moves to the Decisions list; "Problems, 9 days" is pressed; Down arrow reads the first row: "Day 97, RiskGuard unavailable · no risk review, Proposed SELL 100 @ $89.78. Nothing executed. Not a risk decision." | | |
| Move to the note under the charts | "These markers are not rejections. RiskGuard never saw 9 trades, and the simulator executed nothing for them. Rejected by RiskGuard: 0." | | |

## Optional: 390 width

Resize to phone width (or use iOS VoiceOver on the preview).

| Do | Expect | ✓/✗/? | Notes |
|---|---|---|---|
| After a run, find the tabs | "Chart", "Decisions 500", "Details" as tabs; Details is dimmed until a day is selected | | |
| Open **Menu** | A dialog with About, GitHub and the theme choices as radio buttons | | |

## Notes to send back

- Anything marked ✗ or ?, with what VoiceOver said.
- Anything read twice, read in a confusing order, or missing.
- Places where you got lost or didn't know what to do next.
- Your macOS and Safari versions.
