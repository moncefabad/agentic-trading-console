// Agent activity, outcome hero and sparkline. Pure functions: records in, HTML or numbers out.
// Added by Moncef Abad, 2026. Counts come only from fields the simulator already returns.
import { escapeHtml as h, money, pct, signedMoney } from "./format.js";
import { icon } from "./icons.js";
import { RULE_NAMES } from "./states.js";

export function agentStats(records) {
  const s = { days: records.length, signals: 0, holding: 0, proposals: 0, buys: 0, sells: 0, approved: 0, executed: 0, rejected: 0, unavailable: 0, notExecuted: 0, errors: 0, alphaDown: 0, rules: {} };
  for (const r of records) {
    if (r.signal) s.signals++;
    if (r.state === "signal_no_trade") s.holding++;
    if (r.state === "alphabot_unavailable") s.alphaDown++;
    if (!r.proposal) continue;
    s.proposals++;
    if (r.state === "bought") { s.buys++; s.executed++; s.approved++; }
    else if (r.state === "sold") { s.sells++; s.executed++; s.approved++; }
    else if (r.state === "rejected") { s.rejected++; const k = (r.risk && r.risk.rule) || "unknown"; s.rules[k] = (s.rules[k] || 0) + 1; }
    else if (r.state === "riskguard_unavailable") s.unavailable++;
    else if (r.state === "approved_not_executed") { s.approved++; s.notExecuted++; }
    else s.errors++;
  }
  return s;
}

const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
const CHEV = icon("arrow", "chev", 12);

// Which agents took part in one day, from the record itself (never guessed):
// AlphaBot answers every day; RiskGuard is consulted only when there is a proposal; the simulator acts only when something is approved.
export function involvement(r) {
  if (!r) return null;
  const alphabot = r.state === "alphabot_unavailable" ? "down" : "ok";
  const riskguard = !r.proposal ? null : r.state === "riskguard_unavailable" || r.state === "error" ? "down" : r.state === "rejected" ? "blocked" : "ok";
  const simulator = r.executed ? "ok" : r.state === "approved_not_executed" ? "error" : null;
  return { alphabot, riskguard, simulator, hop1: !!r.proposal, hop2: !!simulator };
}

const line = (n, html, filter, label) => (n > 0 && filter
  ? `<button type="button" class="agent-line" data-filter-to="${filter}" aria-label="${h(`${n} ${label}. Show these decisions.`)}"><span>${html}</span>${CHEV}</button>`
  : `<span class="agent-line is-static"><span>${html}</span></span>`);

export function agentFlowHtml(records, { running = false, focus = null, caption = "" } = {}) {
  const s = agentStats(records);
  const reviewed = s.proposals - s.unavailable - s.errors;
  const inv = involvement(focus);
  const tone = (a) => (inv && inv[a] ? ` data-active="true" data-tone="${inv[a]}"` : "");
  const card = (agent, name, role, big, unit, bigFilter, lines) => `<li class="agent-flow-item"><div class="agent-card" data-agent="${agent}"${tone(agent)}>
      <span class="agent-head">${icon(agent)}<span><span class="agent-name">${name}</span><br><span class="agent-role">${role}</span></span></span>
      ${bigFilter && big > 0 ? `<button type="button" class="agent-big" data-filter-to="${bigFilter}" aria-label="${h(`${big} ${unit}. Show these decisions.`)}">${big}<small>${unit}</small></button>` : `<span class="agent-big">${big}<small>${unit}</small></span>`}
      <span class="agent-lines">${lines.join("")}</span></div></li>`;
  const link = (text, active) => `<li class="agent-link"${active ? ' data-active="true"' : ""} aria-hidden="true"><span>${h(text)}</span>${icon("arrow", "", 10)}</li>`;
  const alpha = card("alphabot", "AlphaBot", "Finds crossovers", s.signals, s.signals === 1 ? "signal" : "signals", "fired", [
    line(s.proposals, `<b>${s.proposals}</b> proposed trades`, "proposed", "proposed trades"),
    line(s.holding, s.holding ? `<b>${s.holding}</b> held by position` : "No signals held back", "signals", "held by position"),
    ...(s.alphaDown ? [line(s.alphaDown, `<b>${s.alphaDown}</b> ${s.alphaDown === 1 ? "day" : "days"} with no answer`, "problems", "days with no answer")] : []),
  ]);
  const risk = card("riskguard", "RiskGuard", "Checks every proposal", s.rejected, "blocked", "rejected", [
    line(s.approved, `<b>${s.approved}</b> of <b>${reviewed}</b> approved`, "approved", "approved"),
    s.unavailable ? line(s.unavailable, `<b>${s.unavailable}</b> never reviewed (RiskGuard unavailable)`, "problems", "never reviewed") : line(0, "All proposals reviewed", "", ""),
  ]);
  const sim = card("simulator", "Simulator", "Executes trades", s.executed, s.executed === 1 ? "trade" : "trades", "trades", [
    line(s.buys + s.sells, `<b>${s.buys}</b> bought · <b>${s.sells}</b> sold`, s.buys && !s.sells ? "bought" : s.sells && !s.buys ? "sold" : "trades", "bought or sold"),
    s.notExecuted ? line(s.notExecuted, `<b>${s.notExecuted}</b> approved but not executed`, "problems", "approved but not executed") : line(0, "All approved trades ran", "", ""),
  ]);
  const bar = s.proposals
    ? `<div class="funnel-bar" role="img" aria-label="${h(`Of ${plural(s.proposals, "proposal")}: ${s.executed} executed, ${s.rejected} rejected, ${s.unavailable} without a risk review, ${s.notExecuted + s.errors} other.`)}">${[["executed", s.executed], ["rejected", s.rejected], ["unavailable", s.unavailable], ["error", s.notExecuted + s.errors]].filter(([, n]) => n).map(([k, n]) => `<span class="seg-${k}" style="flex:${n} 1 0"></span>`).join("")}</div>
      <ul class="funnel-legend">${[["executed", "Executed", s.executed, "trades"], ["rejected", "Rejected by RiskGuard", s.rejected, "rejected"], ["unavailable", "No risk review", s.unavailable, "problems"], ["error", "Approved, not executed or error", s.notExecuted + s.errors, "problems"]].filter(([, , n]) => n).map(([k, label, n, f]) => `<li><button type="button" data-filter-to="${f}"><span class="dot seg-${k}"></span>${label} <b>${n}</b></button></li>`).join("")}</ul>`
    : `<p class="muted">${running ? "Waiting for the first proposal…" : "AlphaBot proposed no trades in this run."}</p>`;
  const rules = Object.entries(s.rules).sort((a, b) => b[1] - a[1]);
  const blockers = rules.length
    ? `<div class="blockers"><p class="t-micro muted">Why RiskGuard blocked trades</p>${rules.map(([rule, n]) => `<button type="button" class="blocker" data-filter-to="rule:${h(rule)}" aria-label="${h(`${n} of ${s.rejected} blocked by ${RULE_NAMES[rule] || rule}. Show these decisions.`)}"><span>${h(RULE_NAMES[rule] || rule)}</span><span class="bar" aria-hidden="true"><i style="width:${(100 * n) / s.rejected}%"></i></span><span class="tnum">${n} of ${s.rejected}</span></button>`).join("")}</div>`
    : "";
  const cap = caption ? `<p class="agent-caption" data-live="${running ? "true" : "false"}">${caption}</p>` : "";
  return `<div class="section-title"><h2 class="t-title" id="agents-title">${running ? "How the agents are deciding" : "How the agents decided"}</h2><p>Every day flows from AlphaBot to RiskGuard to the simulator.</p></div>${cap}
    <ol class="agent-flow${running ? " is-live" : ""}" aria-label="Agent flow">${alpha}${link(`${s.proposals} proposals`, inv && inv.hop1)}${risk}${link(`${s.approved} approved`, inv && inv.hop2)}${sim}</ol>
    <div class="funnel">${bar}</div>${blockers}`;
}

let hasHold = false;
export function sparkSvg(records, initial) {
  if (!records.length) return "";
  const vals = records.map((r) => r.portfolio_after.value);
  const lo = Math.min(initial, ...vals); const hi = Math.max(initial, ...vals);
  const span = hi - lo || 1; const W = 600; const H = 100; const padY = 8;
  const x = (i) => (records.length === 1 ? W / 2 : (i / (records.length - 1)) * W);
  const y = (v) => padY + (1 - (v - lo) / span) * (H - 2 * padY);
  const d = vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  let rects = ""; let start = null;
  records.forEach((r, i) => {
    const holding = r.portfolio_after.shares > 0;
    if (holding && start === null) start = i;
    if ((!holding || i === records.length - 1) && start !== null) { const end = holding ? i : i - 1; rects += `<rect class="spark-hold" x="${x(start).toFixed(1)}" y="0" width="${Math.max(1, x(end) - x(start)).toFixed(1)}" height="${H}"/>`; start = null; }
  });
  const base = y(initial).toFixed(1);
  hasHold = rects !== "";
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${h(`Portfolio value over ${records.length} days, from ${money(initial)} to ${money(vals[vals.length - 1])}. Shaded where shares were held.`)}">${rects}<line class="spark-base" x1="0" x2="${W}" y1="${base}" y2="${base}"/><path class="spark-line" d="${d}"/></svg>`;
}

export function outcomeHtml(records, params, { running = false } = {}) {
  const initial = params.sim_initial_cash;
  const last = records[records.length - 1];
  const value = last ? last.portfolio_after.value : initial;
  const diff = value - initial;
  const first = records[0]; const priceMove = first && last ? last.price / first.price - 1 : 0;
  const arrow = diff === 0 ? "" : diff > 0 ? '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2 L11 10 H1 Z" fill="currentColor"/></svg>' : '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1 2 H11 L6 10 Z" fill="currentColor"/></svg>';
  const pctText = `${diff > 0 ? "+" : diff < 0 ? "−" : ""}${Math.abs((diff / initial) * 100).toFixed(1)}%`;
  const priceText = `${priceMove >= 0 ? "+" : "−"}${Math.abs(priceMove * 100).toFixed(1)}%`;
  const st = agentStats(records);
  const fact = (n, label, filter) => (n > 0 ? `<button type="button" class="fact" data-filter-to="${filter}" aria-label="${h(`${n} ${label}. Show these decisions.`)}"><b>${n}</b> ${label}</button>` : `<span class="fact is-static"><b>${n}</b> ${label}</span>`);
  const problems = st.unavailable + st.errors + st.notExecuted + st.alphaDown;
  const spark = sparkSvg(records, initial);
  const legend = `<ul class="spark-legend" aria-label="Sparkline legend">${hasHold ? '<li><i class="sw hold"></i>Shaded: holding shares</li>' : ""}<li><i class="sw base"></i>Dashed: starting value ${h(money(initial))}</li></ul>`;
  return `<div class="hero-fig"><p class="eyebrow">${running ? `Portfolio on day ${records.length} of ${params.sim_days}` : `Portfolio after ${plural(records.length, "day")}`} · simulated</p>
    <p class="hero-value" aria-label="${h(money(value))}">${h(money(value))}</p>
    <p class="hero-delta"><span class="delta-chip">${arrow}${h(signedMoney(diff))} · ${pctText}</span><span class="t-caption muted">from ${h(money(initial))} · price ${priceText}</span></p>
    <div class="hero-facts">${fact(st.executed, st.executed === 1 ? "trade" : "trades", "trades")}${fact(st.rejected, "blocked", "rejected")}${fact(problems, problems === 1 ? "problem" : "problems", "problems")}</div></div>
    <div class="hero-spark">${spark}${legend}</div>`;
}
