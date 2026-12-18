// Agent counts and the outcome hero. Added by Moncef Abad, 2026.
import assert from "node:assert/strict";
import test from "node:test";
import { agentFlowHtml, agentStats, outcomeHtml, sparkSvg } from "../../simulator/static/js/agents.js";

const day = (n, state, extra = {}) => ({ day: n, state, price: 100 + n, signal: null, proposal: null, risk: null, executed: false, portfolio_after: { cash: 100000, shares: 0, value: 100000 }, ...extra });
const proposal = { action: "BUY", quantity: 10, price: 100, value: 1000 };
const records = [
  day(1, "warming_up"),
  day(2, "no_signal"),
  day(3, "bought", { signal: "BUY", proposal, executed: true, portfolio_after: { cash: 99000, shares: 10, value: 100050 } }),
  day(4, "signal_no_trade", { signal: "BUY" }),
  day(5, "rejected", { signal: "SELL", proposal: { ...proposal, action: "SELL" }, risk: { rule: "max_position_size" } }),
  day(6, "riskguard_unavailable", { signal: "SELL", proposal: { ...proposal, action: "SELL" }, risk: { review: "unavailable" } }),
  day(7, "sold", { signal: "SELL", proposal: { ...proposal, action: "SELL" }, executed: true, portfolio_after: { cash: 101000, shares: 0, value: 101000 } }),
  day(8, "alphabot_unavailable", { portfolio_after: { cash: 101000, shares: 0, value: 101000 } }),
];

test("agentStats counts what each agent did", () => {
  const s = agentStats(records);
  assert.equal(s.signals, 5);
  assert.equal(s.holding, 1);
  assert.equal(s.proposals, 4);
  assert.equal(s.approved, 2);
  assert.equal(s.executed, 2);
  assert.equal(s.buys, 1);
  assert.equal(s.sells, 1);
  assert.equal(s.rejected, 1);
  assert.equal(s.unavailable, 1);
  assert.equal(s.alphaDown, 1);
  assert.deepEqual(s.rules, { max_position_size: 1 });
});

test("an outage is never counted as a rejection", () => {
  const s = agentStats([day(1, "riskguard_unavailable", { signal: "BUY", proposal })]);
  assert.equal(s.rejected, 0);
  assert.equal(s.unavailable, 1);
  assert.match(agentFlowHtml([day(1, "riskguard_unavailable", { signal: "BUY", proposal })]), /never reviewed/);
});

test("the flow links each agent to its decisions", () => {
  const html = agentFlowHtml(records);
  assert.match(html, /data-filter-to="rejected"/);
  assert.match(html, /data-filter-to="trades"/);
  assert.match(html, /Max trade size/);
});

test("an empty run says so instead of drawing a bar", () => {
  assert.match(agentFlowHtml([], { running: true }), /Waiting for the first proposal/);
  assert.match(agentFlowHtml([day(1, "no_signal")]), /proposed no trades/);
});

test("outcome shows value, signed change and the price move", () => {
  const html = outcomeHtml(records, { sim_initial_cash: 100000, sim_days: 8 });
  assert.match(html, /\$101,000/);
  assert.match(html, /\+\$1,000 · \+1\.0%/);
  assert.match(html, /price \+/);
});

test("sparkline handles one day and no days", () => {
  assert.equal(sparkSvg([], 100000), "");
  assert.match(sparkSvg([records[2]], 100000), /<svg/);
});

import { involvement } from "../../simulator/static/js/agents.js";

test("involvement reads the record: who actually took part in the day", () => {
  assert.deepEqual(involvement(records[1]), { alphabot: "ok", riskguard: null, simulator: null, hop1: false, hop2: false }); // no signal day
  assert.deepEqual(involvement(records[2]), { alphabot: "ok", riskguard: "ok", simulator: "ok", hop1: true, hop2: true }); // bought
  assert.deepEqual(involvement(records[4]), { alphabot: "ok", riskguard: "blocked", simulator: null, hop1: true, hop2: false }); // rejected
  assert.deepEqual(involvement(records[5]), { alphabot: "ok", riskguard: "down", simulator: null, hop1: true, hop2: false }); // outage
  assert.equal(involvement(records[7]).alphabot, "down");
  assert.equal(involvement(null), null);
});

test("agent counts are buttons that point at real filters", () => {
  const html = agentFlowHtml(records);
  for (const key of ["fired", "proposed", "approved", "rejected", "trades", "problems"]) assert.match(html, new RegExp(`data-filter-to="${key}"`), key);
  assert.match(html, /data-filter-to="rule:max_position_size"/);
  assert.doesNotMatch(html, /<button[^>]*>[^<]*<button/); // no nested buttons
});
