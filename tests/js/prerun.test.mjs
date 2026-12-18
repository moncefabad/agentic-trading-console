// Added by Moncef Abad, 2026. Run with: node --test tests/js/
import assert from "node:assert/strict";
import test from "node:test";
import { money, pct, signedMoney } from "../../simulator/static/js/format.js";
import { capFix, prerunChecks, qtyFix, validate } from "../../simulator/static/js/prerun.js";

const base = {
  alphabot_short_sma: 5, alphabot_long_sma: 30, alphabot_trade_qty: 100, riskguard_max_pos_size: 10000,
  riskguard_max_concentration: 50, sim_days: 100, sim_initial_price: 100, sim_volatility: 2, sim_trend: 0.05,
  sim_seed: null, sim_initial_cash: 100000,
};

test("money and signs use a true minus", () => {
  assert.equal(money(10469.4), "$10,469");
  assert.equal(money(104.694, true), "$104.69");
  assert.equal(money(-1183), "−$1,183");
  assert.equal(signedMoney(8949), "+$8,949");
  assert.equal(signedMoney(-9546), "−$9,546");
  assert.equal(pct(0.542), "54.2%");
});

test("defaults: every BUY above $100 is over the cap, with visible fix maths", () => {
  const { cards, warnings } = prerunChecks(base);
  assert.equal(cards.length, 1);
  const c = cards[0];
  assert.equal(c.kind, "cap_start");
  assert.equal(c.title, "BUYs above $100.00 will be rejected");
  assert.equal(c.body, "With 100 shares and a $10,000 cap, any BUY above $100.00 is over the cap. The price starts at $100.00.");
  assert.deepEqual(c.fixes.map((f) => [f.label, f.value]), [["Set quantity to 66", 66], ["Raise cap to $15,000", 15000]]);
  assert.equal(c.fixes[0].applied.body, "66 × $151.50 = $9,999. BUYs fit the $10,000 cap up to $151.51.");
  assert.match(c.maths, /Set quantity to 66: 66 × \$151\.50 = \$9,999, room for a 50% rise\./);
  assert.match(c.maths, /Raise cap to \$15,000: 100 × \$150\.00 = \$15,000\./);
  assert.match(warnings.alphabot_trade_qty, /100 × \$100\.00 = \$10,000, already at the cap/);
});

test("cap reached later: threshold within 50% of the start", () => {
  const { cards } = prerunChecks({ ...base, alphabot_trade_qty: 80, riskguard_max_pos_size: 9000 });
  assert.equal(cards[0].kind, "cap_later");
  assert.equal(cards[0].title, "BUYs above $112.50 will be rejected");
  assert.match(cards[0].body, /12\.5% above the \$100\.00 starting price/);
  assert.deepEqual(cards[0].fixes.map((f) => f.value), [60, 12000]);
});

test("no warning when the cap leaves more than 50% room", () => {
  assert.equal(prerunChecks({ ...base, alphabot_trade_qty: 50 }).cards.length, 0);
});

test("cash check: one trade costs more than starting cash", () => {
  const { cards } = prerunChecks({ ...base, alphabot_trade_qty: 120, riskguard_max_pos_size: 100000, sim_initial_cash: 10000 });
  const cash = cards.find((c) => c.kind === "cash");
  assert.ok(cash);
  assert.equal(cash.body, "One trade costs $12,000 at the starting price, more than the $10,000 starting cash.");
  assert.equal(cash.fixes[0].value, 100);
});

test("fix helpers", () => {
  assert.equal(qtyFix(10000, 100), 66);
  assert.equal(capFix(100, 100), 15000);
  assert.equal(capFix(80, 100), 12000);
});

test("validation mirrors the server and warns on inverted SMAs", () => {
  const v = validate({ ...base, alphabot_trade_qty: 0, alphabot_short_sma: 40, sim_days: 600 }, 500, true);
  assert.equal(v.errors.alphabot_trade_qty, "Trade quantity must be a whole number of 1 or more.");
  assert.equal(v.errors.sim_days, "Runs are limited to 500 days in the online demo.");
  assert.match(v.warnings.alphabot_short_sma, /now 40 vs 30/);
  assert.deepEqual(validate(base, 500).errors, {});
});
