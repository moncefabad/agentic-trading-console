# Usability Test Script

Agentic Trading Simulator, independent redesign. Moderated, think-aloud, about 35 minutes per person. Three participants.

## What we want to learn

1. Can people tell **why** RiskGuard said no to a trade, without reading code or logs?
2. Can people follow one decision from signal to portfolio effect?
3. When RiskGuard is down, do people still read it as "rejected"? (In the old UI it looked like a rejection.)
4. Does the pre-run warning stop a run that couldn't work, and do people trust the one-click fix?

Three people is a qualitative check, not a measurement. Report what you saw and heard, per person. Don't turn it into percentages or success rates.

## Before the session

- Run `scripts/usability_session.sh` from the repo root. It prints:
  - new UI at http://127.0.0.1:8000/
  - old UI at http://127.0.0.1:8000/classic
  - outage task at http://127.0.0.1:8001/ (new UI with a planned RiskGuard outage)
  - the command that stops RiskGuard, for the old-UI outage task
- Use a fresh browser window at 1440 × 900 or larger. Clear the theme setting (it is stored in the browser).
- Open a copy of `Usability Notes Template.md` for this participant.
- Ask permission before recording the screen or audio. If they say no, take notes only.
- Order: half the participants start on the new UI, half on the old. Suggested: P1 new first, P2 old first, P3 new first.

## Intro (read aloud, about 2 minutes)

> Thanks for helping. I'm testing a tool, not you. There are no wrong answers, and anything that's confusing is useful for me to hear.
>
> This is a simulator. Two software agents work together. AlphaBot watches a made-up price and proposes trades. RiskGuard checks each proposal against some rules and says yes or no. The prices are synthetic. No real money or market is involved.
>
> Please think out loud as you go: what you're looking at, what you expect, what surprises you. I'll mostly stay quiet. If you ask me something I might turn it back to you, because I want to see what you'd do without me here.
>
> Is it OK if I record the screen and audio? It's only for my notes and won't be shared.

## Warm-up (1 minute)

> Before you click anything: what do you think this page is for? What would you do first?

Note: first impression and what they think "Run" will do.

## Tasks

Give each task as written. Don't name the controls. Stop a task after about 5 minutes and move on. That counts as a finding, not a failure.

### Task 1: Set up a run where AlphaBot can actually trade

**Start:** a fresh page, default settings.

> You want to run a 500-day simulation where AlphaBot gets a fair chance to make trades. Set it up and run it.

**Watch for:**
- Do they notice the pre-run warning ("Most BUYs will be rejected") before pressing Run?
- Do they read the maths, or just click the fix?
- Do they trust the fix? Do they press Undo or change other fields?
- Old UI: there is no warning. Do they find out, after the run, that most BUYs were rejected? How?

**Ask after:** "How confident are you that this run will behave the way you wanted?"

### Task 2: Explain one rejection

**Start:** seed 1234, 500 days, default settings. Set the seed in the form if needed.

> Find a day when RiskGuard said no. Tell me, in your own words, why it said no.

**Watch for:**
- The path: chart marker, timeline row, filter or table.
- Can they name the rule and the numbers (limit $10,000, actual $10,713 on day 177)?
- Do they notice it was a SELL, and that the position stayed open?
- Old UI: where do they look? Do they find the reason text?

**Success looks like:** they say which rule failed and by how much, in their own words.

### Task 3: Follow one trade from signal to portfolio

**Start:** the same run.

> Pick a trade that went through. Walk me through what led to it and what it changed.

**Watch for:**
- Do they cover signal, proposal, risk review, execution and portfolio, or skip steps?
- Do they use the A2A messages or Raw JSON tabs? Unprompted or not?
- Do they use Prev/Next or the arrow keys to move between days?

### Task 4: Something went wrong

**New UI start:** http://127.0.0.1:8001/, seed 1234, 500 days, open Advanced and set "Simulate a RiskGuard outage from day" to 88.
**Old UI start:** stop RiskGuard with the printed command, then run seed 1234 at /classic. Restart RiskGuard afterwards.

> This run had a problem. What happened? Did RiskGuard reject any trades?

**Watch for:**
- The key check: do they say "RiskGuard rejected trades"? In this run it rejected none. It didn't respond.
- Do they find which days were affected?
- What would they do next?

### Task 5: Let a colleague see the same run

**Start:** any finished run.

> A colleague wants to see exactly this run on their machine. What would you send them?

**Watch for:**
- Do they find the seed in the summary bar or the status line?
- Do they use Export CSV, Run again (same seed), or copy the settings?

## Second version (about 8 minutes)

Switch to the other UI. Repeat **Task 2** and **Task 4** only. Then ask:

> You've seen two versions. Which would you rather use to check an agent's decisions, and why? What does the other one do better?

## Wrap-up (3 minutes)

- "What was the most confusing moment?"
- "Was there anything you expected to find and couldn't?"
- "If you had one change to make, what would it be?"

Thank them. Stop the recording. Stop the services with Ctrl+C.

## What to observe throughout

- Hesitations longer than about 5 seconds, and what they were looking at.
- Words they use for things. Do they say "rejected", "blocked", "failed", "didn't respond"?
- Whether they read the copy or skim it.
- Use of the keyboard, the table view and the filters.
- Anything they say is wrong, or that is wrong.

## After all three sessions

- Fill in a notes file per person (`Usability Notes P1.md` and so on). Use their words, not your summary.
- List issues with how many people hit them (for example "2 of 3") and a severity:
  - **Blocker:** they couldn't finish the task.
  - **Major:** they finished, but with a wrong belief or a long detour.
  - **Minor:** a slowdown or a wording issue.
- Quotes in the case study only with the participant's OK, and without names.
- Don't claim improvements in numbers. Three sessions show problems and patterns, not rates.
