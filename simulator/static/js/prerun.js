// Field validation and the pre-run check, with the fix maths kept visible.
// Added by Moncef Abad, 2026. Pure functions: tested in tests/js/prerun.test.mjs.
import { money } from "./format.js";

export const MESSAGES = {
  alphabot_short_sma: "Short SMA must be a whole number of 1 or more.",
  alphabot_long_sma: "Long SMA must be a whole number of 1 or more.",
  alphabot_trade_qty: "Trade quantity must be a whole number of 1 or more.",
  sim_days: "Days must be a whole number from 1 to {max}.",
  sim_initial_cash: "Starting cash must be $0 or more.",
  sim_initial_price: "Starting price must be more than $0.",
  sim_volatility: "Volatility must be between 0% and 100% a day.",
  sim_trend: "Drift must be between −10% and +10% a day.",
  riskguard_max_pos_size: "Max trade size must be $0 or more.",
  riskguard_max_concentration: "Max concentration must be between 0% and 100%.",
  sim_seed: "Seed must be a whole number from 0 to 2,147,483,647.",
  simulate_riskguard_outage_from_day: "Outage day must be a whole number of 1 or more.",
};

const isInt = (v) => Number.isInteger(v);

// values: numbers as typed in the form (volatility and drift in % per day).
export function validate(values, maxDays = 10000, demo = false) {
  const errors = {};
  const warnings = {};
  const err = (k) => { errors[k] = MESSAGES[k].replace("{max}", maxDays.toLocaleString("en-US")); };
  if (!isInt(values.alphabot_short_sma) || values.alphabot_short_sma < 1) err("alphabot_short_sma");
  if (!isInt(values.alphabot_long_sma) || values.alphabot_long_sma < 1) err("alphabot_long_sma");
  if (!isInt(values.alphabot_trade_qty) || values.alphabot_trade_qty < 1) err("alphabot_trade_qty");
  if (!isInt(values.sim_days) || values.sim_days < 1 || values.sim_days > maxDays) {
    errors.sim_days = demo && values.sim_days > maxDays ? `Runs are limited to ${maxDays} days in the online demo.` : MESSAGES.sim_days.replace("{max}", maxDays.toLocaleString("en-US"));
  }
  if (!(values.sim_initial_cash >= 0)) err("sim_initial_cash");
  if (!(values.sim_initial_price > 0)) err("sim_initial_price");
  if (!(values.sim_volatility >= 0 && values.sim_volatility <= 100)) err("sim_volatility");
  if (!(values.sim_trend >= -10 && values.sim_trend <= 10)) err("sim_trend");
  if (!(values.riskguard_max_pos_size >= 0)) err("riskguard_max_pos_size");
  if (!isInt(values.riskguard_max_concentration) || values.riskguard_max_concentration < 0 || values.riskguard_max_concentration > 100) err("riskguard_max_concentration");
  if (values.sim_seed !== null && (!isInt(values.sim_seed) || values.sim_seed < 0 || values.sim_seed > 2 ** 31 - 1)) err("sim_seed");
  const outage = values.simulate_riskguard_outage_from_day;
  if (outage !== undefined && outage !== null && (!isInt(outage) || outage < 1)) err("simulate_riskguard_outage_from_day");
  if (!errors.alphabot_short_sma && !errors.alphabot_long_sma && values.alphabot_short_sma >= values.alphabot_long_sma) {
    warnings.alphabot_short_sma = `Check: Short SMA should be shorter than long SMA (now ${values.alphabot_short_sma} vs ${values.alphabot_long_sma}). Crossovers will be inverted.`;
  }
  return { errors, warnings };
}

// Largest quantity that leaves room for a 50% rise from the starting price.
export const qtyFix = (cap, start) => Math.floor(cap / (1.5 * start));
// Cap that fits the current quantity after a 50% rise, rounded up to $1,000.
export const capFix = (qty, start) => Math.ceil((1.5 * qty * start) / 1000) * 1000;

function qtyMaths(q, cap) {
  const shown = Math.floor((cap / q) * 2) / 2; // e.g. 151.50
  const fit = Math.floor((cap / q) * 100) / 100; // e.g. 151.51
  return { shown, fit, text: `${q} × ${money(shown, true)} = ${money(q * shown)}` };
}

// Returns the cards to show above Run. Each card can carry one-click fixes.
export function prerunChecks(values) {
  const out = [];
  const qty = values.alphabot_trade_qty;
  const cap = values.riskguard_max_pos_size;
  const start = values.sim_initial_price;
  const cash = values.sim_initial_cash;
  const warnings = {};
  if (qty >= 1 && cap > 0 && start > 0) {
    const t = cap / qty;
    if (t <= 1.5 * start) {
      const fromStart = t <= start;
      const fixes = [];
      const mathsParts = [];
      const q = qtyFix(cap, start);
      if (q >= 1 && q < qty) {
        const m = qtyMaths(q, cap);
        fixes.push({ label: `Set quantity to ${q}`, field: "alphabot_trade_qty", value: q, applied: { title: `Quantity set to ${q}`, body: `${m.text}. BUYs fit the ${money(cap)} cap up to ${money(m.fit, true)}.` } });
        mathsParts.push(`Set quantity to ${q}: ${m.text}, room for a 50% rise.`);
      }
      const c = capFix(qty, start);
      if (c > cap) {
        fixes.push({ label: `Raise cap to ${money(c)}`, field: "riskguard_max_pos_size", value: c, applied: { title: `Cap raised to ${money(c)}`, body: `${qty} × ${money(c / qty, true)} = ${money(c)}. BUYs fit the cap up to ${money(c / qty, true)}.` } });
        mathsParts.push(`Raise cap to ${money(c)}: ${qty} × ${money(c / qty, true)} = ${money(c)}.`);
      }
      out.push({
        kind: fromStart ? "cap_start" : "cap_later",
        title: fromStart ? "Most BUYs will be rejected" : `BUYs above ${money(t, true)} will be rejected`,
        body: fromStart
          ? `With ${qty} shares and a ${money(cap)} cap, any BUY above ${money(t, true)} is over the cap. The price starts at ${money(start, true)}.`
          : `With ${qty} shares and a ${money(cap)} cap, any BUY above ${money(t, true)} is over the cap. That's ${((t / start - 1) * 100).toFixed(1)}% above the ${money(start, true)} starting price.`,
        fixes,
        maths: mathsParts.join("  "),
      });
      warnings.alphabot_trade_qty = fromStart
        ? `Check: ${qty} × ${money(start, true)} = ${money(qty * start)}, already at the cap.`
        : `Check: BUYs above ${money(t, true)} will be over the cap.`;
      warnings.riskguard_max_pos_size = "Check: any trade worth more is rejected. Applies to BUYs and SELLs.";
    }
  }
  if (qty >= 1 && start > 0 && cash >= 0 && qty * start > cash) {
    const q = Math.floor(cash / start);
    out.push({
      kind: "cash",
      title: "Every BUY will be rejected for cash",
      body: `One trade costs ${money(qty * start)} at the starting price, more than the ${money(cash)} starting cash.`,
      fixes: q >= 1 ? [{ label: `Set quantity to ${q}`, field: "alphabot_trade_qty", value: q, applied: { title: `Quantity set to ${q}`, body: `${q} × ${money(start, true)} = ${money(q * start)}, within starting cash.` } }] : [],
      maths: q >= 1 ? `Set quantity to ${q}: ${q} × ${money(start, true)} = ${money(q * start)}, within starting cash.` : "",
    });
  }
  return { cards: out, warnings };
}
