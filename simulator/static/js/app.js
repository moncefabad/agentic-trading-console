// Redesigned simulator UI. Added by Moncef Abad, 2026.
// Every day ends in one state from the decision state model (design/Decision State Model.md).
import { escapeHtml as h, money, num, pct, signedMoney } from "./format.js";
import { capFix, prerunChecks, qtyFix, validate } from "./prerun.js";
import { FILTERS, getFilter, PROBLEMS, QUIET, RULE_NAMES, RULE_ORDER, glyph, labelFor, LEGEND_LABEL, MARKERS } from "./states.js";
import { renderPrice, renderValue } from "./charts.js";
import { agentFlowHtml, outcomeHtml } from "./agents.js";
import { icon } from "./icons.js";

const cfg = JSON.parse(document.getElementById("app-config").textContent);
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const layout = $("#layout");
const form = $("#run-form");
const side = $("#side");
const announcer = $("#announcer");
const narrowMQ = window.matchMedia("(max-width: 899px)");

const NUMERIC = ["alphabot_short_sma", "alphabot_long_sma", "alphabot_trade_qty", "riskguard_max_pos_size", "riskguard_max_concentration", "sim_days", "sim_initial_price", "sim_volatility", "sim_trend", "sim_seed", "sim_initial_cash", "simulate_riskguard_outage_from_day"];
const PRESETS = {
  default: { alphabot_short_sma: cfg.defaults.alphabot_short_sma, alphabot_long_sma: cfg.defaults.alphabot_long_sma, alphabot_trade_qty: cfg.defaults.alphabot_trade_qty, riskguard_max_pos_size: cfg.defaults.riskguard_max_pos_size, riskguard_max_concentration: cfg.defaults.riskguard_max_concentration, sim_volatility: cfg.defaults.sim_volatility * 100, sim_trend: cfg.defaults.sim_trend * 100 },
  calm: { sim_volatility: 1, sim_trend: 0.02 },
  volatile: { sim_volatility: 4, sim_trend: 0 },
  tight: { riskguard_max_pos_size: 5000, riskguard_max_concentration: 25, alphabot_trade_qty: 40 },
};

const S = {
  params: null, records: [], summary: null, running: false, ctrl: null,
  selected: null, active: null, filter: "all", expanded: new Set(), view: "chart", panel: "timeline", tab: "decision",
  narrowTab: "overview", techOpen: false, page: 0, sortDesc: false, nextAnnounce: 0.1, appliedFix: null, follow: true, chartTimer: 0, showAllPrices: false,
};

// ---------- utilities ----------
const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
function announce(text) { announcer.textContent = ""; window.setTimeout(() => { announcer.textContent = text; }, 30); }
function parseNum(raw) { const t = String(raw).replace(/[$,%\s]/g, "").replace("−", "-"); return t === "" ? null : Number(t); }

function readForm() {
  const values = {};
  for (const name of NUMERIC) { const el = form.elements[name]; if (el) values[name] = parseNum(el.value); }
  for (const name of ["alphabot_url", "riskguard_url"]) { const el = form.elements[name]; if (el) values[name] = el.value.trim(); }
  if (values.sim_seed === null || Number.isNaN(values.sim_seed)) values.sim_seed = form.elements.sim_seed.value.trim() === "" ? null : NaN;
  return values;
}
function apiParams(values) {
  const p = { ...values, sim_volatility: values.sim_volatility / 100, sim_trend: values.sim_trend / 100 };
  if (p.sim_seed === null) delete p.sim_seed;
  if (cfg.demo) { delete p.alphabot_url; delete p.riskguard_url; }
  return Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && !(typeof v === "number" && Number.isNaN(v))));
}
const MONEY_FIELDS = new Set(["riskguard_max_pos_size", "sim_initial_cash"]);
function setField(name, value) { const el = form.elements[name]; if (!el) return; el.value = MONEY_FIELDS.has(name) && value !== "" && !Number.isNaN(Number(value)) ? Number(value).toLocaleString("en-US") : String(value); }

// ---------- settings: validation and the pre-run check ----------
function renderValidation() {
  const values = readForm();
  const { errors, warnings } = validate(values, cfg.maxDays, cfg.demo);
  const pre = Object.keys(errors).length ? { cards: [], warnings: {} } : prerunChecks(values);
  const allWarnings = { ...pre.warnings, ...warnings };
  for (const field of $$(".field", form)) {
    const name = field.id.replace("field-", "");
    const help = $(".help", field);
    const input = form.elements[name];
    if (errors[name]) { field.dataset.state = "error"; help.textContent = `Error: ${errors[name]}`; input.setAttribute("aria-invalid", "true"); }
    else if (allWarnings[name]) { field.dataset.state = "warning"; help.textContent = allWarnings[name]; input.removeAttribute("aria-invalid"); }
    else { delete field.dataset.state; help.textContent = help.dataset.default; input.removeAttribute("aria-invalid"); }
  }
  const box = $("#prerun");
  if (pre.cards.length) {
    S.appliedFix = null;
    box.innerHTML = pre.cards.map((c, i) => `
      <div class="prerun" data-kind="${c.kind}">
        <div class="prerun-head">${glyph("rejected").replace('class="glyph"', 'class="glyph g-rejected"')}<span>${h(c.title)}</span></div>
        <p class="t-caption">${h(c.body)}</p>
        <div class="prerun-actions">${c.fixes.map((f, j) => `<button type="button" class="btn btn-secondary" data-fix="${i}:${j}">${h(f.label)}</button>`).join("")}<button type="button" class="btn btn-ghost" data-run-anyway>Run anyway</button></div>
        ${c.maths ? `<p class="prerun-maths">${h(c.maths)}</p>` : ""}
      </div>`).join("");
    box.dataset.cards = JSON.stringify(pre.cards);
  } else if (S.appliedFix) {
    box.innerHTML = `<div class="prerun" data-kind="applied"><div class="prerun-head"><span>${h(S.appliedFix.title)}</span></div><p class="t-caption">${h(S.appliedFix.body)}</p><div class="prerun-actions"><button type="button" class="btn btn-ghost" data-undo>Undo</button></div></div>`;
  } else box.innerHTML = "";
  const nErr = Object.keys(errors).length;
  const run = $("#run-btn");
  run.disabled = nErr > 0;
  run.textContent = nErr ? `Fix ${plural(nErr, "setting")} to run` : "Run simulation";
  const summary = $("#error-summary");
  if (nErr) {
    summary.hidden = false;
    summary.innerHTML = `<p class="t-strong">${plural(nErr, "setting")} ${nErr === 1 ? "needs" : "need"} fixing before you can run</p>${Object.entries(errors).map(([k, m]) => `<p class="t-caption"><a href="#${k}">${h(m)}</a></p>`).join("")}`;
  } else { summary.hidden = true; summary.innerHTML = ""; }
  if (!S.running && !S.summary) {
    if (pre.cards.length) setStatus({ state: "check", title: pre.cards[0].title, detail: pre.cards[0].body });
    else setStatus({ state: "ready", title: nErr ? `${plural(nErr, "setting")} ${nErr === 1 ? "needs" : "need"} fixing before you can run.` : "Ready.", detail: "Runs use synthetic prices, not market data." });
  }
  return { values, errors };
}
let validateTimer = 0;
form.addEventListener("input", (e) => {
  if (e.target.matches("input")) { $$("[data-preset]").forEach((b) => b.setAttribute("aria-pressed", "false")); }
  window.clearTimeout(validateTimer); validateTimer = window.setTimeout(renderValidation, 120);
});
form.addEventListener("click", (e) => {
  const fix = e.target.closest("[data-fix]");
  if (fix) {
    const cards = JSON.parse($("#prerun").dataset.cards || "[]");
    const [i, j] = fix.dataset.fix.split(":").map(Number);
    const f = cards[i].fixes[j];
    const previous = form.elements[f.field].value;
    setField(f.field, f.value);
    renderValidation();
    S.appliedFix = { ...f.applied, field: f.field, previous };
    renderValidation();
    announce(f.applied.title + ". " + f.applied.body);
    $("#run-btn").focus();
    return;
  }
  if (e.target.closest("[data-undo]") && S.appliedFix) { setField(S.appliedFix.field, S.appliedFix.previous); S.appliedFix = null; renderValidation(); announce("Undone."); return; }
  if (e.target.closest("[data-run-anyway]")) { form.requestSubmit(); return; }
  const preset = e.target.closest("[data-preset]");
  if (preset) {
    const p = PRESETS[preset.dataset.preset];
    for (const [k, v] of Object.entries(p)) setField(k, k === "riskguard_max_pos_size" ? Math.round(v) : v);
    $$("[data-preset]").forEach((b) => b.setAttribute("aria-pressed", String(b === preset)));
    S.appliedFix = null;
    renderValidation();
  }
});
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const { values, errors } = renderValidation();
  if (Object.keys(errors).length) { $("#error-summary").focus(); return; }
  closeDrawer();
  startRun(values);
});

// ---------- status, summary bar, stats ----------
function setStatus({ state, title, detail, actions = "" }) {
  const el = $("#status");
  // While streaming, update in place so the Cancel button (and its focus) survive.
  if (state === "streaming" && el.dataset.state === "streaming" && $("#cancel-btn", el)) {
    $(".status-title", el).textContent = title;
    $(".status-detail", el).textContent = detail;
    const bar = $(".progress", el);
    if (bar && S.params) { bar.setAttribute("aria-valuemax", String(S.params.sim_days)); bar.setAttribute("aria-valuenow", String(S.records.length)); $("span", bar).style.width = `${(100 * S.records.length) / S.params.sim_days}%`; }
    return;
  }
  el.dataset.state = state;
  const icon = state === "completed_with_finding" ? '<svg class="info-icon" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.25" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 9 V14" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/><circle cx="10" cy="6.2" r="1.1" fill="currentColor"/></svg>' : "";
  el.innerHTML = `${icon}<div class="status-text"><p class="status-title">${h(title)}</p>${detail ? `<p class="status-detail">${h(detail)}</p>` : ""}${state === "streaming" ? `<div class="progress" role="progressbar" aria-label="Run progress" aria-valuemin="0" aria-valuemax="${S.params ? S.params.sim_days : 0}" aria-valuenow="${S.records.length}"><span style="width:${S.params ? (100 * S.records.length) / S.params.sim_days : 0}%"></span></div>` : ""}</div>${actions}`;
}
function counts(records = S.records) {
  const c = { trades: 0, rejected: 0, problems: 0, signals: 0, unavailable: 0 };
  for (const r of records) {
    if (r.state === "bought" || r.state === "sold") c.trades++;
    else if (r.state === "rejected") c.rejected++;
    else if (r.state === "signal_no_trade") c.signals++;
    if (PROBLEMS.has(r.state)) c.problems++;
    if (r.state === "riskguard_unavailable") c.unavailable++;
  }
  return c;
}
function renderStatus() {
  renderRunStrip();
  if (S.running) {
    const c = counts();
    const n = S.records.length;
    setStatus({ state: "streaming", title: n ? `Running · day ${n} of ${S.params.sim_days}` : "Connecting to AlphaBot…", detail: n ? `${plural(c.trades, "trade")} · ${c.rejected} rejected · ${plural(c.problems, "problem")} so far` : "Starting the agents…", actions: '<button class="btn btn-secondary" type="button" id="cancel-btn">Cancel</button>' });
    return;
  }
  const s = S.summary;
  if (!s) return;
  let actions = "";
  if (s.state === "completed_no_trades" && s.rejected) actions = '<button class="btn btn-secondary" type="button" data-filter-to="rejected">Show rejected signals</button>';
  if (s.state === "completed_with_errors") actions = '<button class="btn btn-secondary" type="button" data-filter-to="problems">Show affected days</button>';
  if (s.state === "completed_with_finding" && s.finding_day) actions = `<button class="btn btn-secondary" type="button" data-show-day="${s.finding_day}">Show day ${s.finding_day}</button>`;
  if (s.state === "cancelled") actions = '<button class="btn btn-primary" type="button" data-rerun>Run again (same seed)</button>';
  setStatus({ state: s.state, title: s.title, detail: s.detail, actions });
}
function renderSummaryBar() {
  const bar = $("#summary-bar");
  const p = S.params;
  if (!p) { bar.hidden = true; return; }
  bar.hidden = false;
  const summaryHtml = `SMA ${p.alphabot_short_sma} / ${p.alphabot_long_sma} · ${p.alphabot_trade_qty} shares · cap ${h(money(p.riskguard_max_pos_size))} · max ${p.riskguard_max_concentration}% · ${p.sim_days} days · seed <code class="mono">${h(p.sim_seed)}</code>`;
  bar.innerHTML = S.running
    ? `<span class="summary-text">${summaryHtml}</span><span class="t-caption muted">Settings are locked while running</span><button class="btn btn-secondary" type="button" disabled>Edit settings</button>`
    : `<span class="summary-text">${summaryHtml}</span><button class="btn btn-secondary" type="button" id="edit-btn">Edit settings</button><button class="btn btn-primary" type="button" data-rerun>Run again (same seed)</button>`;
}
function agentFocus() {
  if (S.running) { const r = S.records[S.records.length - 1]; return r ? { focus: r, caption: `Latest completed day · <b>Day ${r.day}</b> · ${h(r.title)}` } : { focus: null, caption: "" }; }
  const r = S.selected !== null ? S.records.find((x) => x.day === S.selected) : null;
  return r ? { focus: r, caption: `Selected · <b>Day ${r.day}</b> · ${h(r.title)} <button type="button" class="link-btn" data-open-day="${r.day}">Open decision</button>` } : { focus: null, caption: "" };
}
function renderOutcome() {
  const body = $("#outcome-body"); const agents = $("#agents");
  if (!S.params) { body.hidden = true; agents.hidden = true; return; }
  const { focus, caption } = agentFocus();
  agents.hidden = false;
  agents.innerHTML = agentFlowHtml(S.records, { running: S.running, focus, caption });
  if (!S.records.length) { body.hidden = true; return; }
  body.hidden = false;
  body.innerHTML = outcomeHtml(S.records, S.params, { running: S.running });
}
function renderRunStrip() {
  const el = $("#run-strip");
  if (!S.running || !S.params) { el.hidden = true; el.innerHTML = ""; return; }
  const n = S.records.length; const N = S.params.sim_days;
  const pctNow = Math.min(100, (100 * n) / N);
  el.hidden = false;
  if (!$(".progress", el)) el.innerHTML = '<span class="status-title"></span><div class="progress" role="progressbar" aria-label="Run progress" aria-valuemin="0"><span></span></div><span class="strip-pct tnum"></span><button class="btn btn-secondary js-cancel" type="button">Cancel</button>';
  $(".status-title", el).textContent = n ? `Running · day ${n} of ${N}` : "Connecting to AlphaBot…";
  const bar = $(".progress", el);
  bar.setAttribute("aria-valuemax", String(N)); bar.setAttribute("aria-valuenow", String(n));
  $("span", bar).style.width = `${pctNow}%`;
  $(".strip-pct", el).textContent = `${Math.round(pctNow)}%`;
}

// ---------- charts ----------
function legendHtml() {
  const p = S.params;
  const present = Object.keys(MARKERS).filter((s) => S.records.some((r) => r.state === s));
  return `<ul class="legend" aria-label="Legend">
    <li><span class="swatch-line" style="border-color:var(--chart-price)"></span>Price</li>
    <li><span class="swatch-line" style="border-color:var(--chart-sma-short);border-top-style:dashed"></span>SMA ${p.alphabot_short_sma}</li>
    <li><span class="swatch-line" style="border-color:var(--chart-sma-long);border-top-style:dashed"></span>SMA ${p.alphabot_long_sma}</li>
    ${present.map((s) => `<li><span class="g-${{ bought: "executed", sold: "executed", rejected: "rejected", signal_no_trade: "signal", riskguard_unavailable: "unavailable", alphabot_unavailable: "unavailable", approved_not_executed: "error", error: "error" }[s]}" style="display:inline-flex">${glyph(s)}</span>${h(LEGEND_LABEL[s])}</li>`).join("")}
    <li><span class="swatch-line" style="border-color:var(--chart-limit);border-top-style:dashed"></span>Size cap at ${money(p.riskguard_max_pos_size / p.alphabot_trade_qty, true)}</li>
  </ul>`;
}
function chartSummary() {
  const c = counts();
  return `Price chart for ${plural(S.records.length, "simulated day")}: ${plural(c.trades, "trade")}, ${c.rejected} rejected by RiskGuard, ${c.unavailable} with no risk review. Switch to the table view for exact values.`;
}
function ensureChartShell() {
  const host = $("#charts");
  if ($("#price-plot", host)) return;
  host.innerHTML = `
    <section class="card" aria-labelledby="price-title">
      <div class="card-head"><h2 class="t-heading" id="price-title">Price · SMA ${S.params.alphabot_short_sma} / ${S.params.alphabot_long_sma}</h2><div id="price-legend"></div></div>
      <div class="plot" id="price-plot" role="img"></div>
    </section>
    <div id="below-price"></div>`;
}
async function renderCharts(force = false) {
  if (!S.params) return;
  ensureChartShell();
  $("#price-legend").innerHTML = legendHtml();
  const priceEl = $("#price-plot");
  priceEl.setAttribute("aria-label", chartSummary());
  const total = S.params.sim_days;
  const below = $("#below-price");
  const done = !S.running && S.summary;
  if (done && S.summary.state === "completed_no_trades") below.innerHTML = zeroTradesHtml();
  else if (!$("#value-plot", below)) below.innerHTML = `<section class="card" aria-labelledby="value-title"><div class="card-head"><h2 class="t-heading" id="value-title">Portfolio value (simulated)</h2><ul class="legend"><li><span class="swatch-line" style="border-color:var(--chart-price)"></span>Total value</li><li><span style="display:inline-block;width:14px;height:8px;background:var(--bg-selected)"></span>Holding shares</li></ul></div><div class="plot plot-value" id="value-plot" role="img" aria-label="Portfolio value over the run (simulated). The table view lists the same values."></div></section><div id="outage-note"></div>`;
  const note = $("#outage-note");
  const c = counts();
  if (note) note.innerHTML = c.unavailable ? `<div class="note" role="note">${glyph("riskguard_unavailable").replace('class="glyph"', 'class="glyph g-unavailable"')}<p>These markers are not rejections. RiskGuard never saw ${plural(c.unavailable, "trade")}, and the simulator executed nothing for them. Rejected by RiskGuard: ${c.rejected}.</p></div>` : "";
  try {
    const onPick = (day) => { const r = S.records.find((x) => x.day === day); if (r && MARKERS[r.state]) openDetail(day); else selectDay(day); };
    const flt = getFilter(S.filter);
    await renderPrice(priceEl, { records: S.records, params: S.params, total, selected: S.selected, dim: S.filter === "all" ? null : flt.test }, onPick, onChartHover);
    const valueEl = $("#value-plot");
    if (valueEl) await renderValue(valueEl, { records: S.records, total, selected: S.selected }, onPick);
  } catch (err) {
    priceEl.innerHTML = `<p class="muted" style="padding:var(--space-4)">${h(err.message)} The table view has the same data.</p>`;
  }
}
function onChartHover(day) {
  $$("#timeline .row.is-hover").forEach((el) => el.classList.remove("is-hover"));
  if (day === null) return;
  const row = $(`#row-d${day}`);
  if (!row) return;
  row.classList.add("is-hover");
  const list = $("#timeline");
  if (list && (row.offsetTop < list.scrollTop || row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)) list.scrollTop = Math.max(0, row.offsetTop - list.clientHeight / 2);
}
function scheduleCharts() {
  if (S.chartTimer) return;
  S.chartTimer = window.setTimeout(() => { S.chartTimer = 0; renderCharts(); }, 250);
}
function zeroTradesHtml() {
  const p = S.params;
  const buys = S.records.filter((r) => r.state === "rejected" && r.proposal.action === "BUY");
  const sigs = S.records.filter((r) => r.state === "signal_no_trade");
  const q = qtyFix(p.riskguard_max_pos_size, p.sim_initial_price);
  const c = capFix(p.alphabot_trade_qty, p.sim_initial_price);
  const shown = Math.floor((p.riskguard_max_pos_size / q) * 2) / 2;
  const listDays = (rs) => rs.map((r) => r.day).join(", ").replace(/, ([^,]*)$/, " and $1");
  return `<section class="card explain" aria-labelledby="zero-title">
    <div class="prerun-head">${glyph("rejected").replace('class="glyph"', 'class="glyph g-rejected"')}<h2 class="t-title" id="zero-title">No trades in this run. The portfolio stayed at ${money(p.sim_initial_cash)}.</h2></div>
    ${buys.length ? `<p>AlphaBot proposed ${plural(buys.length, "BUY")} (day${buys.length > 1 ? "s" : ""} ${listDays(buys)}). ${buys.every((r) => r.risk && r.risk.rule === "max_position_size") ? `Each was over the ${money(p.riskguard_max_pos_size)} trade size cap: ${buys.map((r) => `${r.proposal.quantity} × ${money(r.proposal.price, true)} = ${money(r.proposal.value)}`).join(", ")}.` : "RiskGuard rejected each one; open them for the rule and numbers."} ${h(S.summary.detail)}</p>` : `<p>${h(S.summary.detail)}</p>`}
    ${sigs.length ? `<p class="muted">The ${plural(sigs.length, "other signal")} (day${sigs.length > 1 ? "s" : ""} ${listDays(sigs)}) led to no trade. ${h(sigs[0].reason)}</p>` : ""}
    <div class="explain-actions">
      ${q >= 1 && q < p.alphabot_trade_qty ? `<button class="btn btn-primary" type="button" data-fix-run="alphabot_trade_qty:${q}">Set quantity to ${q} and run again</button>` : ""}
      <button class="btn btn-secondary" type="button" data-fix-run="riskguard_max_pos_size:${c}">Raise cap to ${money(c)} and run again</button>
      ${buys.length ? '<button class="btn btn-ghost" type="button" data-filter-to="rejected">Show rejected signals</button>' : ""}
    </div>
    ${q >= 1 ? `<p class="prerun-maths">${q} × ${money(shown, true)} = ${money(q * shown)}. Same seed, so you see the effect of that one change.</p>` : ""}
  </section>`;
}

// ---------- timeline ----------
function filterCount(key) { const f = getFilter(key); return S.records.filter((r) => f.test(r)).length; }
function timelineItems() {
  const f = getFilter(S.filter);
  const items = [];
  if (S.filter !== "all") { for (const r of S.records) if (f.test(r)) items.push({ type: "row", key: `d${r.day}`, r }); return items; }
  let group = null;
  for (const r of S.records) {
    if (QUIET.has(r.state)) {
      if (!group || group.state !== r.state) { group = { type: "group", state: r.state, from: r.day, to: r.day, records: [r] }; items.push(group); }
      else { group.to = r.day; group.records.push(r); }
    } else { group = null; items.push({ type: "row", key: `d${r.day}`, r }); }
  }
  const out = [];
  items.forEach((it, idx) => {
    if (it.type !== "group") { out.push(it); return; }
    it.key = `g${it.from}`;
    const row = (r) => ({ type: "row", key: `d${r.day}`, r });
    if (it.records.length === 1) { out.push(row(it.records[0])); return; }
    if (S.expanded.has(it.key)) { out.push({ ...it, open: true }); it.records.forEach((r) => out.push(row(r))); return; }
    out.push({ ...it, live: S.running && idx === items.length - 1 });
  });
  return out;
}
function rowHtml(r) {
  const meta = r.state === "bought" || r.state === "sold" ? `cash ${signedMoney(r.cash_flow)}` : r.proposal && r.state === "rejected" ? `value ${money(r.proposal.value)}` : "";
  const sel = S.selected === r.day;
  return `<li role="option" class="row" id="row-d${r.day}" data-key="d${r.day}" data-day="${r.day}" data-state="${r.state}" aria-selected="${sel}" tabindex="${S.active === `d${r.day}` ? 0 : -1}">
    <span class="day">Day ${r.day}</span><span class="gbadge">${glyph(r.state)}</span><span>${r.title.startsWith(labelFor(r)) ? "" : `<span class="sr-only">${h(labelFor(r))}. </span>`}<span class="row-title">${h(r.title)}</span><br><span class="row-reason">${h(r.reason)}</span></span><span class="meta">${h(meta)}</span></li>`;
}
function groupHtml(g) {
  const n = g.records.length;
  const label = g.state === "warming_up" ? "Warming up" : "No signal";
  const visible = g.open ? `Days ${g.from}\u2013${g.to} \u00b7 ${label} \u00b7 hide ${n} days` : `Days ${g.from}\u2013${g.to} \u00b7 ${label} \u00b7 ${n} days${g.live ? " (so far)" : ""}`;
  const state = g.open ? "expanded. Enter hides them." : "collapsed. Enter shows them.";
  return `<li role="option" class="group-row" data-key="${g.key}" data-group="${g.key}" aria-selected="false" tabindex="${S.active === g.key ? 0 : -1}"><span aria-hidden="true">${g.open ? "\u25be" : "\u25b8"}</span>${g.state === "warming_up" ? glyph("warming_up").replace('class="glyph"', 'class="glyph g-quiet"') : ""}${h(visible)}<span class="sr-only">, ${state}</span></li>`;
}
function renderTimeline() {
  if (S.panel !== "timeline") return;
  layout.dataset.panel = "timeline";
  const N = S.params ? S.params.sim_days : 0;
  const items = timelineItems();
  if (!S.active || !items.some((i) => i.key === S.active)) S.active = items.length ? items[S.running ? items.length - 1 : 0].key : null;
  const filtered = S.filter !== "all";
  const fLabel = getFilter(S.filter).label;
  const sub = filtered ? `${filterCount(S.filter)} of ${S.records.length} days · ${fLabel} only` : `${S.running ? `${S.records.length} of ${N}` : S.records.length} days · newest last`;
  const focused = side.contains(document.activeElement) ? document.activeElement : null;
  const restore = focused ? (focused.dataset.key ? `[data-key="${focused.dataset.key}"]` : focused.dataset.filter ? `[data-filter="${focused.dataset.filter}"]` : focused.id ? `#${focused.id}` : null) : null;
  const prevList = $("#timeline");
  const scrollTop = prevList ? prevList.scrollTop : 0;
  const atBottom = prevList ? prevList.scrollHeight - prevList.scrollTop - prevList.clientHeight < 40 : true;
  side.innerHTML = `<div class="panel">
    <div class="panel-head"><div class="titles"><h2 class="t-title" id="timeline-title">Decisions</h2><p class="t-caption muted">${h(sub)}${filtered ? ' · <button class="btn btn-ghost" type="button" data-filter-to="all" style="min-height:0;padding:0 2px;font-size:12px">Clear filter</button>' : ""}</p></div><button class="btn btn-ghost" type="button" id="export-csv-side" ${S.running ? "disabled" : ""}>Export CSV</button></div>
    <div class="filters" role="group" aria-label="Filter decisions">${FILTERS.filter((f) => !f.hidden).map((f) => { const n = f.key === "all" ? S.records.length : filterCount(f.key); const empty = n === 0 && f.key !== "all"; return `<button type="button" class="chip" data-filter="${f.key}" aria-pressed="${S.filter === f.key}"${empty ? ' aria-disabled="true"' : ""} aria-label="${f.label}, ${n} ${n === 1 ? "day" : "days"}">${f.label} <span class="n">${n}</span></button>`; }).join("")}</div>
    <ul class="timeline" id="timeline" role="listbox" aria-labelledby="timeline-title">${items.length ? items.map((it) => (it.type === "group" ? groupHtml(it) : rowHtml(it.r))).join("") : `<li class="empty-filter">${S.records.length ? `No ${fLabel.toLowerCase()} days in this run.` : "Waiting for day 1…"}</li>`}</ul>
    <div class="panel-foot"><span>${S.running ? "Live: following the newest day" : "Select a row to move the chart crosshair. Enter opens details."}</span><button class="btn btn-ghost" type="button" data-view-to="table">View as table</button></div>
  </div>`;
  const list = $("#timeline");
  if (S.running && S.follow && atBottom) list.scrollTop = list.scrollHeight; else list.scrollTop = scrollTop;
  if (restore) { const el = $(restore, side); if (el) el.focus({ preventScroll: true }); }
}
function focusItem(key) {
  S.active = key;
  $$("#timeline [data-key]").forEach((el) => el.setAttribute("tabindex", el.dataset.key === key ? "0" : "-1"));
  const el = $(`#timeline [data-key="${key}"]`);
  if (el) { el.focus(); el.scrollIntoView({ block: "nearest" }); }
}
function selectDay(day, { scroll = true } = {}) {
  S.selected = day;
  S.active = `d${day}`;
  const pageSize = 25;
  const idx = S.records.findIndex((r) => r.day === day);
  if (idx >= 0) S.page = Math.floor((S.sortDesc ? S.records.length - 1 - idx : idx) / pageSize);
  if (S.panel === "timeline") {
    const keyIsVisible = timelineItems().some((i) => i.key === `d${day}`);
    if (!keyIsVisible) { const g = timelineItems().find((i) => i.type === "group" && day >= i.from && day <= i.to); if (g) S.expanded.add(g.key); }
    renderTimeline();
    if (scroll) { const el = $(`#row-d${day}`); if (el) el.scrollIntoView({ block: "nearest" }); }
  }
  if (S.view === "table") renderTable();
  renderCharts(); renderOutcome();
}
side.addEventListener("click", (e) => {
  const chip = e.target.closest("[data-filter]");
  if (chip) { if (chip.getAttribute("aria-disabled") === "true") return; S.filter = chip.dataset.filter; S.active = null; renderTimeline(); renderCharts(); return; }
  const group = e.target.closest("[data-group]");
  if (group) { const k = group.dataset.group; if (S.expanded.has(k)) S.expanded.delete(k); else S.expanded.add(k); S.active = k; renderTimeline(); focusItem(k); return; }
  const row = e.target.closest(".row");
  if (row) { openDetail(Number(row.dataset.day)); return; }
  if (e.target.closest("#export-csv-side")) exportCsv();
});
side.addEventListener("mouseover", (e) => {
  const row = e.target.closest(".row");
  const gd = $("#price-plot");
  if (!row || !gd || !gd.data || !window.Plotly) return;
  const r = S.records.find((x) => x.day === Number(row.dataset.day));
  const name = r && MARKERS[r.state] ? LEGEND_LABEL[r.state] : null;
  const ti = name ? gd.data.findIndex((t) => t.name === name) : -1;
  if (ti < 0) return;
  const pi = gd.data[ti].x.indexOf(r.day);
  if (pi >= 0) { try { window.Plotly.Fx.hover(gd, [{ curveNumber: ti, pointNumber: pi }]); } catch { /* chart not ready */ } }
});
side.addEventListener("mouseout", (e) => { if (e.target.closest(".row") && window.Plotly && $("#price-plot") && $("#price-plot").data) { try { window.Plotly.Fx.unhover($("#price-plot")); } catch { /* chart not ready */ } } });
side.addEventListener("keydown", (e) => {
  if (e.target.closest("#timeline")) {
    const keys = $$("#timeline [data-key]").map((el) => el.dataset.key);
    const i = keys.indexOf(S.active);
    let next = null;
    if (e.key === "ArrowDown") next = keys[Math.min(keys.length - 1, i + 1)];
    else if (e.key === "ArrowUp") next = keys[Math.max(0, i - 1)];
    else if (e.key === "Home") next = keys[0];
    else if (e.key === "End") next = keys[keys.length - 1];
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (S.active && S.active.startsWith("g")) { if (S.expanded.has(S.active)) S.expanded.delete(S.active); else S.expanded.add(S.active); const k = S.active; renderTimeline(); focusItem(k); }
      else if (S.active) openDetail(Number(S.active.slice(1)));
      return;
    }
    if (next) { e.preventDefault(); S.follow = false; if (next.startsWith("d")) { S.selected = Number(next.slice(1)); renderTimeline(); renderCharts(); } focusItem(next); }
  }
  if (e.key === "Escape" && S.panel === "detail") { e.preventDefault(); closeDetail(); }
});

// ---------- trade detail ----------
function decisionDays() { return S.records.filter((r) => !QUIET.has(r.state)).map((r) => r.day); }
function ruleRows(r) {
  const p = S.params;
  const prop = r.proposal;
  const before = r.portfolio_before;
  const order = RULE_ORDER[prop.action] || [];
  const failRule = r.state === "rejected" ? r.risk.rule : null;
  const maxConc = p.riskguard_max_concentration / 100;
  const cap = p.riskguard_max_pos_size;
  const postShares = before.shares + prop.quantity;
  const postConc = (postShares * prop.price) / (before.cash - prop.value + postShares * prop.price);
  const values = {
    sufficient_cash: { limit: `needs ${money(prop.value)}`, actual: `has ${money(before.cash)}`, pass: `Passed · ${money(before.cash - prop.value)} to spare` },
    max_concentration: { limit: `limit ${pct(maxConc)}`, actual: `actual ${pct(postConc)}`, pass: `Passed · ${((maxConc - postConc) * 100).toFixed(1)} pts to spare` },
    max_position_size: { limit: `limit ${money(cap)}`, actual: `actual ${money(prop.value)}`, pass: `Passed · ${money(cap - prop.value)} to spare` },
    sufficient_shares: { limit: `needs ${prop.quantity} shares`, actual: `holds ${before.shares}`, pass: "Passed" },
  };
  if (failRule && !order.includes(failRule)) return `<p>${h(r.risk.reason || "")}</p>`;
  let reached = true;
  return order.map((rule) => {
    const v = values[rule];
    let result = "pass"; let text = v.pass; let mark = '<svg class="glyph" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5 L6.5 12 L13 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    if (!reached) { result = "not_checked"; text = "Not checked: RiskGuard stops at the first rule that fails."; mark = glyph("no_signal").replace('class="glyph"', 'class="glyph g-quiet"'); }
    else if (rule === failRule) {
      result = "fail"; reached = false;
      const lim = r.risk.limit; const act = r.risk.actual;
      text = rule === "max_concentration" ? `Over by ${((act - lim) * 100).toFixed(1)} pts` : rule === "sufficient_cash" ? `Short by ${money(act - lim)}` : rule === "sufficient_shares" ? `Short by ${act - lim} shares` : `Over by ${money(act - lim)} (${(((act - lim) / lim) * 100).toFixed(1)}%)`;
      mark = glyph("rejected").replace('class="glyph"', 'class="glyph g-rejected"');
      if (rule === "max_concentration") { v.limit = `limit ${pct(lim)}`; v.actual = `actual ${pct(act)}`; }
      if (rule === "max_position_size") { v.limit = `limit ${money(lim)}`; v.actual = `actual ${money(act)}`; }
    }
    const name = RULE_NAMES[rule];
    const sr = result === "pass" ? "Passed" : result === "fail" ? "Failed" : "Not checked";
    return `<div class="rule" data-result="${result}"><span title="${sr}">${mark}<span class="sr-only">${sr}: </span></span><div><div class="rule-name">${h(name)}</div><div class="rule-values"><span>${h(v.limit)}</span><span class="actual">${result === "not_checked" ? "actual —" : h(v.actual)}</span></div><div class="rule-result">${h(text)}</div></div></div>`;
  }).join("");
}
function portfolioTable(r) {
  const p = S.params;
  const b = r.portfolio_before; const a = r.portfolio_after;
  const exp = (x) => (x.value ? (x.shares * r.price) / x.value : 0);
  const row = (k, cur, chg, post, hyp) => `<tr><td>${k}</td><td>${cur}</td><td>${chg}</td><td${hyp ? ' class="hyp"' : ""}>${post}</td></tr>`;
  if (r.executed) {
    return `<table class="ptable"><caption class="sr-only">Portfolio before and after</caption><thead><tr><th scope="col"><span class="sr-only">Item</span></th><th scope="col">Current</th><th scope="col">Change</th><th scope="col">Post-trade</th></tr></thead><tbody>
      ${row("Cash", money(b.cash), signedMoney(a.cash - b.cash), money(a.cash))}
      ${row("Shares", b.shares, (a.shares - b.shares > 0 ? "+" : "") + (a.shares - b.shares), a.shares)}
      ${row("Exposure", pct(exp(b)), `${((exp(a) - exp(b)) * 100 >= 0 ? "+" : "−")}${Math.abs((exp(a) - exp(b)) * 100).toFixed(1)} pts`, pct(exp(a)))}</tbody></table>`;
  }
  if (r.proposal) {
    const pr = r.proposal;
    const hc = pr.action === "BUY" ? b.cash - pr.value : b.cash + pr.value;
    const hs = pr.action === "BUY" ? b.shares + pr.quantity : b.shares - pr.quantity;
    const hv = hc + hs * r.price;
    return `<table class="ptable"><caption class="sr-only">Portfolio now and if the trade had executed</caption><thead><tr><th scope="col"><span class="sr-only">Item</span></th><th scope="col">Current</th><th scope="col">Change</th><th scope="col" class="hyp">If executed (didn't happen)</th></tr></thead><tbody>
      ${row("Cash", money(b.cash), "—", money(hc), true)}
      ${row("Shares", b.shares, "—", hs, true)}
      ${row("Exposure", pct(exp(b)), "—", pct(hv ? (hs * r.price) / hv : 0), true)}</tbody></table>`;
  }
  return `<table class="ptable"><caption class="sr-only">Portfolio (unchanged)</caption><thead><tr><th scope="col"><span class="sr-only">Item</span></th><th scope="col">Current</th><th scope="col">Change</th><th scope="col">After</th></tr></thead><tbody>${row("Cash", money(b.cash), "—", money(a.cash))}${row("Shares", b.shares, "—", a.shares)}${row("Value", money(b.value), "—", money(a.value))}</tbody></table>`;
}
function signalSection(r) {
  const p = S.params; const s5 = `SMA ${p.alphabot_short_sma}`; const s30 = `SMA ${p.alphabot_long_sma}`;
  if (r.state === "alphabot_unavailable") return "<p>AlphaBot didn't respond, so there is no signal for this day.</p>";
  if (r.state === "warming_up") return `<p>Not enough prices yet.</p><p class="fig-s muted">${h(r.reason)}</p>`;
  if (r.signal && r.prev_sma_short != null && r.sma_short != null) {
    const up = r.signal === "BUY";
    return `<p>${s5} crossed ${up ? "above" : "below"} ${s30}.</p><p class="fig-s muted">Day ${r.day - 1}: ${s5} ${num(r.prev_sma_short)} ${up ? "≤" : "≥"} ${s30} ${num(r.prev_sma_long)}  →  Day ${r.day}: ${s5} ${num(r.sma_short)} ${up ? ">" : "<"} ${s30} ${num(r.sma_long)} (crossed ${up ? "above" : "below"})</p>`;
  }
  if (r.sma_short != null && r.sma_long != null) return `<p>No crossover.</p><p class="fig-s muted">${s5} ${num(r.sma_short)} stayed ${r.sma_short > r.sma_long ? "above" : "below"} ${s30} ${num(r.sma_long)}.</p>`;
  return `<p>${h(r.reason)}</p>`;
}
function proposalSection(r) {
  if (!r.proposal) return `<p>No proposal.</p><p class="t-caption muted">${h(r.state === "signal_no_trade" ? r.reason : "AlphaBot only proposes a trade on a crossover.")}</p>`;
  const pr = r.proposal;
  let context = "";
  if (pr.action === "BUY") context = r.portfolio_before.shares === 0 ? "Opens a position (the strategy was flat)." : "Adds to the position.";
  else { const opened = [...S.records].reverse().find((x) => x.day < r.day && x.state === "bought"); context = `${r.state === "sold" ? "Closes" : "Would close"} the position${opened ? ` opened on day ${opened.day}` : ""}.`; }
  return `<p class="fig-s" style="font-size:13px;line-height:20px;font-weight:500">${pr.action} ${pr.quantity} TECH @ ${money(pr.price, true)} = ${money(pr.value)}</p><p class="t-caption muted">${h(context)}</p>`;
}
function riskSection(r) {
  if (!r.proposal) return '<p class="muted">Not reached: no trade was proposed.</p>';
  if (r.state === "riskguard_unavailable") return `<p>No risk review. RiskGuard didn't answer, so no rules ran. This isn't a risk decision.</p>${cfg.environment === "demo" ? "" : `<p class="fig-s muted">${h(r.risk.reason)}</p>`}`;
  if (r.state === "error") return `<p>RiskGuard's reply couldn't be used.</p><p class="fig-s muted">${h(r.risk ? r.risk.reason : r.raw_reason)}</p>`;
  const rows = ruleRows(r);
  const total = (RULE_ORDER[r.proposal.action] || []).length;
  const note = r.state === "rejected"
    ? (r.proposal.action === "SELL" && r.risk.rule === "max_position_size" && r.portfolio_before.shares <= r.proposal.quantity ? "This SELL would have closed the position. The size cap applies to exits too, so the position stays open." : "")
    : `${total} of ${total} rules passed. Margins are computed from the proposal and the limits.`;
  return `${rows}${note ? `<p class="t-caption${r.state === "rejected" ? "" : " muted"}">${h(note)}</p>` : ""}`;
}
function executionSection(r) {
  if (r.executed) return `<p>Executed: ${r.state === "bought" ? "bought" : "sold"} ${r.proposal.quantity} at ${money(r.proposal.price, true)}.</p>`;
  if (r.state === "approved_not_executed") return `<p>${h(r.title.replace("Approved, not executed · ", "Not executed: "))}.</p><p class="t-caption muted">${h(r.reason)}</p>`;
  if (r.proposal) return `<p>Not executed.${r.proposal.action === "SELL" ? ` The position stays open (${r.portfolio_before.shares} shares).` : ""}</p>`;
  return '<p class="muted">Nothing to execute.</p>';
}
function jsonHtml(obj, highlight = []) {
  const text = JSON.stringify(obj, null, 2);
  return h(text).split("\n").map((line) => (highlight.some((k) => line.trimStart().startsWith(`&quot;${k}&quot;`)) ? `<span class="new">${line}</span>` : line)).join("\n");
}
function badgeFor(r) {
  const text = r.state === "rejected" ? `Rejected by RiskGuard · ${RULE_NAMES[r.risk.rule] || "risk rule"}` : r.state === "bought" ? "Bought · executed" : r.state === "sold" ? "Sold · executed" : r.state === "riskguard_unavailable" ? "RiskGuard unavailable · no risk review" : labelFor(r);
  return `<span class="badge" data-state="${r.state}">${glyph(r.state)}${h(text)}</span>`;
}
function traceTones(r) {
  const hasProposal = !!r.proposal;
  const signal = r.state === "alphabot_unavailable" ? "warn" : r.state === "warming_up" || r.state === "no_signal" ? "muted" : "pass";
  const risk = !hasProposal ? "muted" : r.state === "riskguard_unavailable" ? "warn" : r.state === "error" ? "error" : r.state === "rejected" ? "fail" : "pass";
  const exec = r.executed ? "pass" : r.state === "approved_not_executed" ? "error" : "muted";
  return { signal, proposal: hasProposal ? "pass" : "muted", risk, exec, portfolio: r.executed ? "pass" : "muted" };
}
function verdictLine(r) {
  if (!r.proposal) return "";
  if (r.state === "riskguard_unavailable") return `<p class="verdict">${glyph("riskguard_unavailable").replace('class="glyph"', 'class="glyph g-unavailable"')}No verdict: RiskGuard didn't answer</p>`;
  if (r.state === "rejected") return `<p class="verdict">${glyph("rejected").replace('class="glyph"', 'class="glyph g-rejected"')}Rejected · ${h(RULE_NAMES[r.risk.rule] || "risk rule")}</p>`;
  if (r.state === "error") return "";
  return `<p class="verdict"><svg class="glyph g-executed" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5 L6.5 12 L13 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>Approved by RiskGuard</p>`;
}
function sameRuleLink(r) {
  if (r.state !== "rejected" || !r.risk || !r.risk.rule) return "";
  const n = S.records.filter((x) => x.state === "rejected" && x.risk && x.risk.rule === r.risk.rule).length;
  return `<button type="button" class="btn btn-ghost btn-inline" data-filter-to="rule:${h(r.risk.rule)}">Show all ${n} blocked by ${h(RULE_NAMES[r.risk.rule] || r.risk.rule)}</button>`;
}
function renderDetail(focusTitle = false) {
  const r = S.records.find((x) => x.day === S.selected);
  if (!r) { S.panel = "timeline"; renderTimeline(); return; }
  layout.dataset.panel = "detail";
  const dd = decisionDays();
  const i = dd.indexOf(r.day);
  const title = r.proposal ? `Day ${r.day} · ${r.proposal.action} ${r.proposal.quantity} TECH (synthetic) @ ${money(r.proposal.price, true)}` : `Day ${r.day} · ${labelFor(r)}`;
  const req = { ...r.a2a.request };
  if (!S.showAllPrices && Array.isArray(req.historical_prices)) { const hp = req.historical_prices; req.historical_prices = hp.length > 2 ? `[${num(hp[0])}, … ${hp.length} values …, ${num(hp[hp.length - 1])}]` : hp; }
  const tone = traceTones(r);
  const step = (n, agent, name, label, t, html) => `<li class="trace-step" data-tone="${t}" data-agent="${agent}"><span class="trace-node">${icon(agent)}</span><section class="trace-card" aria-labelledby="sec-${n}"><div class="trace-head"><h3 id="sec-${n}">${label}</h3><span class="who">${name}</span></div>${html}</section></li>`;
  const trace = [
    step(1, "alphabot", "AlphaBot", "Signal", tone.signal, signalSection(r)),
    step(2, "alphabot", "AlphaBot", "Proposal", tone.proposal, proposalSection(r)),
    step(3, "riskguard", "RiskGuard", "Risk review", tone.risk, verdictLine(r) + riskSection(r) + sameRuleLink(r)),
    step(4, "simulator", "Simulator", "Execution", tone.exec, executionSection(r)),
    step(5, "simulator", "Simulator", "Portfolio", tone.portfolio, portfolioTable(r)),
  ].join("");
  const tech = `<details class="tech" id="tech"${S.techOpen ? " open" : ""}><summary>Technical details<span class="t-caption muted">A2A messages and raw JSON</span></summary><div class="tech-body">
      <div class="json-head"><h3 class="t-heading">Request to AlphaBot · day ${r.day}</h3><button class="btn btn-ghost" type="button" data-copy="request">Copy JSON</button></div>
      <pre class="json" tabindex="0" aria-label="Request JSON">${jsonHtml(req)}</pre>
      <p class="t-caption muted">A2A message/send · DataPart · one context per run. <button class="btn btn-ghost" type="button" id="toggle-prices">${S.showAllPrices ? "Collapse prices" : "Show all prices"}</button></p>
      <div class="json-head"><h3 class="t-heading">Response from AlphaBot · artifact "response"</h3><button class="btn btn-ghost" type="button" data-copy="response">Copy JSON</button></div>
      <pre class="json" tabindex="0" aria-label="Response JSON">${jsonHtml(r.a2a.response, ["signal", "short_sma", "long_sma", "rule", "limit", "actual", "review"])}</pre>
      <p class="t-caption muted">Blue lines are the decision fields this console adds; older agents omit them. RiskGuard's verdict is shown as AlphaBot reported it; the simulator doesn't capture the AlphaBot→RiskGuard messages.</p>
      <div class="json-head"><h3 class="t-heading">Day ${r.day} record</h3><button class="btn btn-ghost" type="button" data-copy="record">Copy JSON</button></div>
      <pre class="json" tabindex="0" aria-label="Day record JSON">${jsonHtml(r)}</pre></div></details>`;
  side.innerHTML = `<div class="panel detail" role="region" aria-labelledby="detail-title">
    <div class="detail-sticky"><div class="detail-bar"><button class="btn btn-ghost" type="button" id="detail-back" aria-label="Back to decisions">${icon("back", "", 16)}<span class="lbl">Decisions</span></button><span class="spacer"></span>
      <button class="btn btn-ghost" type="button" id="detail-prev" aria-label="Previous decision" ${i <= 0 ? "disabled" : ""}>${icon("prev", "", 16)}<span class="lbl">Prev</span></button><button class="btn btn-ghost" type="button" id="detail-next" aria-label="Next decision" ${i < 0 || i >= dd.length - 1 ? "disabled" : ""}><span class="lbl">Next</span>${icon("next", "", 16)}</button></div>
    <div class="detail-head"><h2 class="t-title" id="detail-title" tabindex="-1">${h(title)}</h2>${badgeFor(r)}</div></div>
    <ol class="trace" aria-label="Decision trace">${trace}</ol>
    ${tech}
    <div class="detail-foot"><button class="btn btn-secondary btn-block" type="button" id="show-on-chart">Show on chart</button></div>
  </div>`;
  if (focusTitle) $("#detail-title").focus();
}
function openDetail(day) {
  S.selected = day; S.active = `d${day}`; S.panel = "detail"; S.tab = "decision"; S.showAllPrices = false;
  if (narrowMQ.matches) setNarrowTab("decisions");
  renderDetail(true); renderCharts(); renderOutcome();
  if (S.view === "table") renderTable();
}
function closeDetail() {
  S.panel = "timeline";
  if (narrowMQ.matches) setNarrowTab("decisions");
  renderTimeline();
  const el = $(`#row-d${S.selected}`);
  if (el) { el.scrollIntoView({ block: "nearest" }); el.focus(); }
}
side.addEventListener("click", async (e) => {
  if (e.target.closest("#detail-back")) { closeDetail(); return; }
  const dd = decisionDays();
  if (e.target.closest("#detail-prev")) { const i = dd.indexOf(S.selected); if (i > 0) { S.selected = dd[i - 1]; renderDetail(true); renderCharts(); renderOutcome(); } return; }
  if (e.target.closest("#detail-next")) { const i = dd.indexOf(S.selected); if (i < dd.length - 1) { S.selected = dd[i + 1]; renderDetail(true); renderCharts(); renderOutcome(); } return; }
  if (e.target.closest("#toggle-prices")) { S.showAllPrices = !S.showAllPrices; renderDetail(); return; }
  if (e.target.closest("#show-on-chart")) { S.panel = "timeline"; renderTimeline(); setNarrowTab("chart"); window.scrollTo(0, 0); return; }
  const copy = e.target.closest("[data-copy]");
  if (copy) {
    const r = S.records.find((x) => x.day === S.selected);
    const obj = copy.dataset.copy === "request" ? r.a2a.request : copy.dataset.copy === "response" ? r.a2a.response : r;
    try { await navigator.clipboard.writeText(JSON.stringify(obj, null, 2)); copy.textContent = "Copied"; } catch { copy.textContent = "Copy failed"; }
    window.setTimeout(() => { copy.textContent = "Copy JSON"; }, 1500);
  }
});
side.addEventListener("toggle", (e) => { if (e.target.id === "tech") S.techOpen = e.target.open; }, true);

// ---------- table view ----------
function renderTable() {
  const host = $("#table-view");
  if (S.view !== "table") { host.hidden = true; return; }
  host.hidden = false;
  const pageSize = 25;
  const rows = S.sortDesc ? [...S.records].reverse() : S.records;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  S.page = Math.min(S.page, pages - 1);
  const slice = rows.slice(S.page * pageSize, S.page * pageSize + pageSize);
  const p = S.params;
  $("#view-range").textContent = slice.length ? `Days ${slice[0].day}–${slice[slice.length - 1].day} of ${S.records.length}` : "";
  host.innerHTML = `<div class="card table-card"><div class="table-scroll"><table class="data-table">
    <caption>Daily data (same as the charts)</caption>
    <thead><tr><th scope="col" aria-sort="${S.sortDesc ? "descending" : "ascending"}"><button type="button" id="sort-day">Day ${S.sortDesc ? "↓" : "↑"}</button></th><th scope="col">Price</th><th scope="col">SMA ${p.alphabot_short_sma}</th><th scope="col">SMA ${p.alphabot_long_sma}</th><th scope="col" class="state-col">State</th><th scope="col">Cash</th><th scope="col">Shares</th><th scope="col">Value (simulated)</th></tr></thead>
    <tbody>${slice.map((r) => `<tr data-day="${r.day}" data-state="${r.state}" aria-selected="${S.selected === r.day}" tabindex="0"><td>${r.day}</td><td>${money(r.price, true)}</td><td>${num(r.sma_short)}</td><td>${num(r.sma_long)}</td><td class="state-col"><span data-state="${r.state}" style="display:inline-flex;gap:6px;align-items:center">${glyph(r.state)}${h(labelFor(r))}</span></td><td>${money(r.portfolio_after.cash)}</td><td>${r.portfolio_after.shares}</td><td>${money(r.portfolio_after.value)}</td></tr>`).join("")}</tbody>
  </table></div><div class="pager"><span>CSV includes all ${S.records.length} days and every decision field.</span><button class="btn btn-ghost" type="button" id="page-prev" ${S.page === 0 ? "disabled" : ""}>‹ Previous</button><span class="tnum" style="flex:none">${S.page + 1} / ${pages}</span><button class="btn btn-ghost" type="button" id="page-next" ${S.page >= pages - 1 ? "disabled" : ""}>Next ›</button></div></div>`;
}
$("#table-view").addEventListener("click", (e) => {
  if (e.target.closest("#sort-day")) { S.sortDesc = !S.sortDesc; S.page = 0; renderTable(); return; }
  if (e.target.closest("#page-prev")) { S.page--; renderTable(); return; }
  if (e.target.closest("#page-next")) { S.page++; renderTable(); return; }
  const tr = e.target.closest("tr[data-day]");
  if (tr) selectDay(Number(tr.dataset.day));
});
$("#table-view").addEventListener("keydown", (e) => {
  const tr = e.target.closest("tr[data-day]");
  if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openDetail(Number(tr.dataset.day)); }
});
function setView(view) {
  S.view = view;
  $("#view-chart").setAttribute("aria-pressed", String(view === "chart"));
  $("#view-table").setAttribute("aria-pressed", String(view === "table"));
  $("#charts").hidden = view !== "chart";
  $("#narrow-view-toggle").textContent = view === "chart" ? "View as table" : "View as chart";
  $("#view-range").textContent = "";
  renderTable();
  if (view === "chart") renderCharts();
}
$("#view-chart").addEventListener("click", () => setView("chart"));
$("#narrow-view-toggle").addEventListener("click", () => setView(S.view === "chart" ? "table" : "chart"));
$("#view-table").addEventListener("click", () => setView("table"));

// ---------- CSV ----------
function exportCsv() {
  const cols = ["seed", "day", "price", "sma_short", "sma_long", "state", "label", "title", "reason", "signal", "action", "quantity", "proposal_price", "trade_value", "rule", "limit", "actual", "review", "executed", "cash_before", "shares_before", "value_before", "cash_after", "shares_after", "value_after"];
  const esc = (v) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [cols.join(",")];
  for (const r of S.records) {
    const pr = r.proposal || {}; const rk = r.risk || {};
    lines.push([S.params.sim_seed, r.day, r.price, r.sma_short, r.sma_long, r.state, labelFor(r), r.title, r.reason, r.signal, pr.action, pr.quantity, pr.price, pr.value, rk.rule, rk.limit, rk.actual, rk.review, r.executed, r.portfolio_before.cash, r.portfolio_before.shares, r.portfolio_before.value, r.portfolio_after.cash, r.portfolio_after.shares, r.portfolio_after.value].map(esc).join(","));
  }
  const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `simulated-run-seed-${S.params.sim_seed}.csv` });
  document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  announce(`Exported ${S.records.length} days as CSV.`);
}
$("#export-csv").addEventListener("click", exportCsv);

// ---------- run lifecycle ----------
async function* sseEvents(body) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value.replace(/\r\n/g, "\n");
    let idx;
    while ((idx = buf.indexOf("\n\n")) >= 0) {
      const chunk = buf.slice(0, idx); buf = buf.slice(idx + 2);
      let event = "message"; const data = [];
      for (const line of chunk.split("\n")) { if (line.startsWith("event:")) event = line.slice(6).trim(); else if (line.startsWith("data:")) data.push(line.slice(5).trimStart()); }
      if (data.length) yield { event, data: JSON.parse(data.join("\n")) };
    }
  }
}
function enterRunView() {
  layout.dataset.view = "run";
  $("#empty").hidden = true; $("#failed").hidden = true;
  $("#chart-area").hidden = false;
  $("#bottom-nav").hidden = false;
  $("#agents").hidden = false;
  layout.dataset.panel = "timeline";
  $("#charts").innerHTML = "";
  setView("chart");
  setNarrowTab("overview");
  window.scrollTo(0, 0);
}
function renderTabCount() {
  const n = S.records.length;
  $("#nav-count").textContent = n ? String(n) : "";
}
function renderAll() { renderTabCount(); renderStatus(); renderSummaryBar(); renderOutcome(); if (S.panel === "timeline") renderTimeline(); scheduleCharts(); }
let rafPending = false;
function scheduleRender() { if (rafPending) return; rafPending = true; requestAnimationFrame(() => { rafPending = false; renderAll(); }); }
function clientSummary(state) {
  const c = counts(); const n = S.records.length;
  return { state, title: `Cancelled at day ${n} of ${S.params.sim_days}.`, detail: "Results so far are shown.", trades: c.trades, rejected: c.rejected, problems: c.problems };
}
async function startRun(values) {
  if (S.ctrl) S.ctrl.abort();
  Object.assign(S, { params: null, records: [], summary: null, selected: null, active: null, filter: "all", panel: "timeline", tab: "decision", page: 0, follow: true, nextAnnounce: 0.1 });
  S.expanded.clear();
  S.ctrl = new AbortController();
  S.running = true;
  const qs = new URLSearchParams(apiParams(values));
  S.params = { ...apiParams(values), sim_seed: values.sim_seed ?? "…" };
  enterRunView();
  renderAll();
  announce("Run started.");
  let resp;
  try { resp = await fetch(`/api/stream?${qs}`, { signal: S.ctrl.signal, headers: { Accept: "text/event-stream" } }); }
  catch (err) { if (err.name !== "AbortError") connectionLost(); return; }
  if (resp.status === 422) { const body = await resp.json(); S.running = false; backToSetup(); showServerErrors(body.errors || {}); return; }
  if (resp.status === 429) { const body = await resp.json(); S.running = false; S.summary = body; renderAll(); announce(body.title); return; }
  if (!resp.ok || !resp.body) { connectionLost(); return; }
  try {
    for await (const ev of sseEvents(resp.body)) {
      if (ev.event === "start") { S.params = ev.data.params; $("#sim-label").textContent = `Simulated · synthetic data · seed ${S.params.sim_seed}`; $("#charts").innerHTML = ""; scheduleRender(); }
      else if (ev.event === "day") {
        S.records.push(ev.data.record);
        const frac = S.records.length / S.params.sim_days;
        if (frac >= S.nextAnnounce) { const c = counts(); announce(`Day ${S.records.length} of ${S.params.sim_days}. ${plural(c.trades, "trade")}, ${c.rejected} rejected.`); S.nextAnnounce = Math.floor(frac * 10 + 1) / 10; }
        scheduleRender();
      } else if (ev.event === "end") { S.summary = ev.data.summary; S.running = false; finishRun(); }
      else if (ev.event === "failed") { S.running = false; failedToStart(ev.data); }
    }
  } catch (err) { if (err.name === "AbortError") return; connectionLost(); return; }
  if (S.running) connectionLost();
}
function finishRun() {
  S.follow = false;
  S.active = null;
  renderAll(); renderCharts(true);
  const list = $("#timeline"); if (list) list.scrollTop = 0;
  announce(`${S.summary.title}. ${S.summary.detail}`);
}
function cancelRun() {
  if (!S.running) return;
  S.ctrl.abort(); S.running = false;
  S.summary = clientSummary("cancelled");
  renderAll(); renderCharts(true);
  announce(S.summary.title + " Results so far are shown.");
}
function connectionLost() {
  S.running = false;
  S.summary = { state: "connection_lost", title: `Connection lost${S.records.length ? ` at day ${S.records.length}` : ""}.`, detail: "The stream stopped before the run finished. Results so far are shown; run again with the same seed to replay it." };
  renderAll();
  announce(S.summary.title);
}
function failedToStart(data) {
  layout.dataset.view = "setup";
  $("#chart-area").hidden = true; $("#bottom-nav").hidden = true; $("#outcome-body").hidden = true; $("#agents").hidden = true; $("#summary-bar").hidden = true; $("#run-strip").hidden = true;
  $("#empty").hidden = true;
  setStatus({ state: "failed_to_start", title: data.title, detail: data.detail, actions: '<button class="btn btn-primary" type="button" id="try-again">Try again</button>' });
  const f = $("#failed");
  f.hidden = false;
  f.innerHTML = cfg.environment === "demo"
    ? `<h2 class="t-title">No results yet. The run stopped before day 1.</h2><p class="muted">The demo agents didn't respond. Nothing was simulated, so there are no decisions to show. Your settings are kept.</p>`
    : `<h2 class="t-title">No results yet. The run stopped before day 1.</h2><p class="muted">The simulator couldn't reach AlphaBot at ${h(data.params ? data.params.alphabot_url : "")}. Nothing was simulated, so there are no decisions to show.</p><ol class="steps"><li>In the project folder, start AlphaBot: uv run python -m alphabot</li><li>Check RiskGuard too: uv run python -m riskguard</li><li>Press Try again. Your settings and seed are kept.</li></ol><p class="t-caption muted">Details: ${h(data.error || "")}</p>`;
  S.summary = null; S.params = null;
  announce(data.title + " " + data.detail);
  $("#try-again").focus();
}
function backToSetup() {
  layout.dataset.view = "setup";
  $("#chart-area").hidden = true; $("#bottom-nav").hidden = true; $("#outcome-body").hidden = true; $("#agents").hidden = true; $("#summary-bar").hidden = true; $("#run-strip").hidden = true;
  $("#empty").hidden = false;
  S.params = null; S.summary = null;
}
function showServerErrors(errors) {
  for (const [name, msg] of Object.entries(errors)) { const field = $(`#field-${name}`); if (field) { field.dataset.state = "error"; $(".help", field).textContent = `Error: ${msg}`; form.elements[name].setAttribute("aria-invalid", "true"); } }
  const n = Object.keys(errors).length;
  setStatus({ state: "failed_to_start", title: `Couldn't start: ${plural(n, "setting")} ${n === 1 ? "needs" : "need"} fixing.`, detail: Object.values(errors).join(" ") });
  const first = Object.keys(errors)[0];
  if (first && form.elements[first]) form.elements[first].focus();
}
function rerunSameSeed() {
  if (!S.params) return;
  const p = S.params;
  setField("sim_seed", p.sim_seed);
  const { values, errors } = renderValidation();
  if (!Object.keys(errors).length) startRun(values);
}
document.addEventListener("click", (e) => {
  if (e.target.closest("#cancel-btn, .js-cancel")) { cancelRun(); return; }
  if (e.target.closest("[data-rerun]")) { rerunSameSeed(); return; }
  if (e.target.closest("#try-again")) { form.requestSubmit(); return; }
  if (e.target.closest("#edit-btn")) { openDrawer(); return; }
  const openDay = e.target.closest("[data-open-day]");
  if (openDay) { openDetail(Number(openDay.dataset.openDay)); return; }
  const showDay = e.target.closest("[data-show-day]");
  if (showDay) {
    const day = Number(showDay.dataset.showDay);
    S.filter = "all"; S.panel = "timeline";
    if (narrowMQ.matches) setNarrowTab("decisions");
    selectDay(day);
    const row = $(`#row-d${day}`);
    if (row) { row.scrollIntoView({ block: "center" }); focusItem(`d${day}`); }
    return;
  }
  const to = e.target.closest("[data-filter-to]");
  if (to) { S.filter = to.dataset.filterTo; S.panel = "timeline"; S.active = null; if (narrowMQ.matches) setNarrowTab("decisions"); renderTimeline(); renderCharts(); const list = $("#timeline"); if (list) list.focus(); return; }
  const fixRun = e.target.closest("[data-fix-run]");
  if (fixRun) { const [field, value] = fixRun.dataset.fixRun.split(":"); setField(field, value); setField("sim_seed", S.params.sim_seed); const { values, errors } = renderValidation(); if (!Object.keys(errors).length) startRun(values); return; }
  const viewTo = e.target.closest("[data-view-to]");
  if (viewTo) { setView(viewTo.dataset.viewTo); if (narrowMQ.matches) setNarrowTab("chart"); return; }
  const open = e.target.closest("[data-open]");
  if (open) { const d = document.getElementById(open.dataset.open); const menu = $("#menu-dialog"); if (menu.open && d !== menu) menu.close(); d.showModal(); }
});

// ---------- settings drawer (edit after a run) ----------
const settingsEl = $("#settings");
function openDrawer() {
  settingsEl.classList.add("drawer"); settingsEl.setAttribute("role", "dialog"); settingsEl.setAttribute("aria-modal", "true");
  const close = document.createElement("button"); close.type = "button"; close.className = "btn btn-ghost"; close.id = "drawer-close"; close.textContent = "Close"; close.style.alignSelf = "flex-end";
  settingsEl.prepend(close);
  form.elements.alphabot_short_sma.focus();
}
function closeDrawer() {
  if (!settingsEl.classList.contains("drawer")) return;
  settingsEl.classList.remove("drawer"); settingsEl.removeAttribute("role"); settingsEl.removeAttribute("aria-modal");
  const c = $("#drawer-close"); if (c) c.remove();
  const edit = $("#edit-btn") || (narrowMQ.matches ? $('[data-nav="setup"]') : null); if (edit) edit.focus();
}
settingsEl.addEventListener("click", (e) => { if (e.target.closest("#drawer-close")) closeDrawer(); });
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (settingsEl.classList.contains("drawer")) { closeDrawer(); return; }
  if (S.panel === "detail" && !e.target.closest("#side")) closeDetail();
});
settingsEl.addEventListener("keydown", (e) => {
  if (e.key !== "Tab" || !settingsEl.classList.contains("drawer")) return;
  const focusables = $$("button:not([disabled]), input, summary, a[href]", settingsEl).filter((el) => el.offsetParent !== null);
  const first = focusables[0]; const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});

// ---------- narrow sections (bottom navigation) ----------
function setNarrowTab(tab) {
  if (tab === "details") tab = "decisions";
  S.narrowTab = tab;
  layout.dataset.tab = tab;
  $$("[data-nav]").forEach((b) => { if (b.dataset.nav === "setup") return; if (b.dataset.nav === tab) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  if (tab === "chart") renderCharts();
}
$("#bottom-nav").addEventListener("click", (e) => {
  const b = e.target.closest("[data-nav]");
  if (!b) return;
  if (b.dataset.nav === "setup") { openDrawer(); return; }
  if (S.panel === "detail") { S.panel = "timeline"; renderTimeline(); }
  setNarrowTab(b.dataset.nav);
  window.scrollTo(0, 0);
});

// ---------- theme ----------
function applyTheme(choice) {
  if (choice === "light" || choice === "dark") document.documentElement.dataset.theme = choice; else delete document.documentElement.dataset.theme;
  try { if (choice === "system") localStorage.removeItem("theme"); else localStorage.setItem("theme", choice); } catch { /* storage unavailable: theme still applies for this visit */ }
  $("#theme-select").value = choice;
  $$("[data-theme-choice]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.themeChoice === choice)));
  if (S.params) renderCharts(true);
}
let storedTheme = "system";
try { storedTheme = localStorage.getItem("theme") || "system"; } catch { storedTheme = "system"; }
$("#theme-select").addEventListener("change", (e) => applyTheme(e.target.value));
$$("[data-theme-choice]").forEach((b) => b.addEventListener("click", () => applyTheme(b.dataset.themeChoice)));
$$(".nav-ico").forEach((el) => { el.outerHTML = icon(el.dataset.icon, "nav-svg", 22); });
$$("legend[data-agent]").forEach((l) => l.insertAdjacentHTML("afterbegin", icon(l.dataset.agent)));
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (S.params) renderCharts(true); });

// ---------- empty state ----------
function renderEmpty() {
  const items = [["warming_up", "Warming up", "Not enough prices yet for the long average."], ["no_signal", "No signal", "The averages didn't cross."], ["signal_no_trade", "Signal, already holding", "They crossed, but the position means no new trade."], ["bought", "Bought or sold", "Proposed, approved by RiskGuard, executed."], ["rejected", "Rejected", "Blocked by RiskGuard. You see the rule, the limit and the actual value."], ["riskguard_unavailable", "RiskGuard unavailable", "No risk review happened. Nothing executed. Never shown as a rejection."], ["approved_not_executed", "Approved, not executed", "Approved, but the simulator couldn't execute it (e.g. not enough cash)."], ["error", "Error", "Something else went wrong. Raw messages are one click away."]];
  const agent = (id, name, role, lines) => `<li class="agent-flow-item"><div class="agent-card" data-agent="${id}"><span class="agent-head">${icon(id)}<span><span class="agent-name">${name}</span><br><span class="agent-role">${role}</span></span></span><span class="agent-lines">${lines.map((l) => `<span>${l}</span>`).join("")}</span></div></li>`;
  const link = (t) => `<li class="agent-link" aria-hidden="true"><span>${t}</span>${icon("arrow", "", 10)}</li>`;
  $("#empty").innerHTML = `<div class="empty-hero"><span class="eyebrow">Agent observability for trading simulations</span>
      <h2 id="empty-title">See every decision your trading agents make, and why.</h2>
      <p>Two rule-based agents trade a synthetic market. AlphaBot proposes a trade, RiskGuard approves or blocks it, and the console shows the rule, the numbers and what happened next.</p></div>
    <ol class="agent-flow" aria-label="How a day works">${agent("alphabot", "AlphaBot", "Strategy · finds crossovers", ["Watches two moving averages", "Proposes a BUY or SELL on a crossover"])}${link("A2A")}${agent("riskguard", "RiskGuard", "Risk · checks every proposal", ["Checks cash, size and concentration", "Approves or blocks, with the rule"])}${link("A2A")}${agent("simulator", "Simulator", "Market · executes trades", ["Executes approved trades", "Tracks cash, shares and value"])}</ol>
    <div class="empty-hero"><h3 class="t-heading">Every day ends in exactly one outcome</h3></div>
    <ul class="states-legend">${items.map(([s, l, d]) => `<li><span class="badge" data-state="${s}">${glyph(s)}${h(l)}</span><span class="t-caption muted">${h(d)}</span></li>`).join("")}</ul>
    <p class="t-caption muted">Simulation with synthetic data; not financial advice.</p>`;
}

// ---------- init ----------
renderEmpty();
applyTheme(storedTheme);
renderValidation();
window.__sim = S; // exposed for end-to-end tests
