// Filters test whole day records; hidden filters back the agent counts. Added by Moncef Abad, 2026.
import assert from "node:assert/strict";
import test from "node:test";
import { FILTERS, getFilter, glyph } from "../../simulator/static/js/states.js";

const rec = (state, extra = {}) => ({ state, signal: null, proposal: null, risk: null, ...extra });

test("every agent count has a matching filter", () => {
  const count = (key, rs) => rs.filter(getFilter(key).test).length;
  const rs = [rec("bought", { signal: "BUY", proposal: {} }), rec("sold", { signal: "SELL", proposal: {} }), rec("rejected", { signal: "SELL", proposal: {}, risk: { rule: "max_position_size" } }), rec("signal_no_trade", { signal: "BUY" }), rec("riskguard_unavailable", { signal: "BUY", proposal: {} }), rec("no_signal")];
  assert.equal(count("fired", rs), 5);
  assert.equal(count("proposed", rs), 4);
  assert.equal(count("approved", rs), 2);
  assert.equal(count("trades", rs), 2);
  assert.equal(count("bought", rs), 1);
  assert.equal(count("sold", rs), 1);
  assert.equal(count("rejected", rs), 1);
  assert.equal(count("problems", rs), 1);
  assert.equal(count("rule:max_position_size", rs), 1);
  assert.equal(count("rule:max_concentration", rs), 0);
});

test("only five filters are chips; the rest are reached from the agent counts", () => {
  assert.deepEqual(FILTERS.filter((f) => !f.hidden).map((f) => f.key), ["all", "trades", "rejected", "signals", "problems"]);
  assert.equal(getFilter("rule:max_position_size").label, "Rejected · Max trade size");
  assert.equal(getFilter("nonsense").key, "all");
});

test("warming up uses a static hourglass, not a spinner-like dashed ring", () => {
  const svg = glyph("warming_up");
  assert.doesNotMatch(svg, /stroke-dasharray/);
  assert.doesNotMatch(svg, /<circle/);
  assert.doesNotMatch(svg, /animate/);
});
