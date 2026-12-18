// Day-state vocabulary: glyphs, labels, chart markers and filters.
// Added by Moncef Abad, 2026. Glyph shapes match the Figma "Glyph" component set.

const SVG = {
  warming_up: '<path d="M4.5 2.5 H11.5 M4.5 13.5 H11.5 M5.25 2.5 V4.6 C5.25 6.6 8 7.3 8 8 C8 8.7 5.25 9.4 5.25 11.4 V13.5 M10.75 2.5 V4.6 C10.75 6.6 8 7.3 8 8 C8 8.7 10.75 9.4 10.75 11.4 V13.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
  no_signal: '<path d="M4 8 H12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  signal_no_trade: '<circle cx="8" cy="8" r="5.25" fill="none" stroke="currentColor" stroke-width="1.75"/>',
  bought: '<path d="M8 2.5 L14 13 H2 Z" fill="currentColor"/>',
  sold: '<path d="M2 3 H14 L8 13.5 Z" fill="currentColor"/>',
  rejected: '<path d="M3.5 3.5 L12.5 12.5 M12.5 3.5 L3.5 12.5" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"/>',
  riskguard_unavailable: '<path d="M8 1.75 L14.25 8 L8 14.25 L1.75 8 Z" fill="none" stroke="currentColor" stroke-width="1.75" stroke-dasharray="2.6 1.8"/>',
  alphabot_unavailable: '<path d="M8 1.75 L14.25 8 L8 14.25 L1.75 8 Z" fill="none" stroke="currentColor" stroke-width="1.75" stroke-dasharray="2.6 1.8"/><circle cx="8" cy="8" r="1.6" fill="currentColor"/>',
  approved_not_executed: '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.75"/><path d="M8 5 V8.6" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/><circle cx="8" cy="11" r="1" fill="currentColor"/>',
  error: '<circle cx="8" cy="8" r="6.25" fill="currentColor"/><path d="M8 4.75 V8.75" stroke="var(--bg-surface)" stroke-width="1.75" stroke-linecap="round"/><circle cx="8" cy="11.2" r="1" fill="var(--bg-surface)"/>',
};

export const LABELS = {
  warming_up: "Warming up",
  no_signal: "No signal",
  signal_no_trade: "Signal, already holding",
  bought: "Bought",
  sold: "Sold",
  rejected: "Rejected",
  riskguard_unavailable: "RiskGuard unavailable",
  alphabot_unavailable: "AlphaBot unavailable",
  approved_not_executed: "Approved, not executed",
  error: "Error",
};

export const QUIET = new Set(["warming_up", "no_signal"]);
export const PROBLEMS = new Set(["riskguard_unavailable", "alphabot_unavailable", "approved_not_executed", "error"]);

// Filters test a whole day record. Chips show the visible ones; the hidden ones are reached from the agent counts.
const BOUGHT_OR_SOLD = new Set(["bought", "sold"]);
export const FILTERS = [
  { key: "all", label: "All", test: () => true },
  { key: "trades", label: "Trades", test: (r) => BOUGHT_OR_SOLD.has(r.state) },
  { key: "rejected", label: "Rejected", test: (r) => r.state === "rejected" },
  { key: "signals", label: "Signals", test: (r) => r.state === "signal_no_trade" },
  { key: "problems", label: "Problems", test: (r) => PROBLEMS.has(r.state) },
  { key: "fired", label: "Signals fired", hidden: true, test: (r) => !!r.signal },
  { key: "proposed", label: "Trade proposals", hidden: true, test: (r) => !!r.proposal },
  { key: "approved", label: "Approved by RiskGuard", hidden: true, test: (r) => BOUGHT_OR_SOLD.has(r.state) || r.state === "approved_not_executed" },
  { key: "bought", label: "Bought", hidden: true, test: (r) => r.state === "bought" },
  { key: "sold", label: "Sold", hidden: true, test: (r) => r.state === "sold" },
];

// A filter by key, including "rule:<id>" (rejected by that rule).
export function getFilter(key) {
  if (key.startsWith("rule:")) { const id = key.slice(5); return { key, label: `Rejected · ${RULE_NAMES[id] || id}`, hidden: true, test: (r) => r.state === "rejected" && !!r.risk && r.risk.rule === id }; }
  return FILTERS.find((f) => f.key === key) || FILTERS[0];
}

export const RULE_NAMES = {
  max_position_size: "Max trade size",
  max_concentration: "Max concentration",
  sufficient_cash: "Enough cash",
  sufficient_shares: "Enough shares",
  valid_proposal: "Valid proposal",
  positive_quantity_and_price: "Positive quantity and price",
  positive_portfolio_value: "Positive portfolio value",
  known_action: "Known action",
};
export const RULE_ORDER = { BUY: ["sufficient_cash", "max_concentration", "max_position_size"], SELL: ["sufficient_shares", "max_position_size"] };

// Plotly marker per state. Colours are CSS custom properties resolved at render time.
export const MARKERS = {
  bought: { symbol: "triangle-up", color: "--state-executed", size: 11 },
  sold: { symbol: "triangle-down", color: "--state-executed", size: 11 },
  rejected: { symbol: "x", color: "--state-rejected", size: 11 },
  signal_no_trade: { symbol: "circle-open", color: "--state-signal", size: 10, open: true },
  riskguard_unavailable: { symbol: "diamond-open", color: "--state-unavailable", size: 11, open: true },
  alphabot_unavailable: { symbol: "diamond-open-dot", color: "--state-unavailable", size: 11, open: true },
  approved_not_executed: { symbol: "square-open", color: "--state-error", size: 10, open: true },
  error: { symbol: "circle", color: "--state-error", size: 10 },
};
export const LEGEND_LABEL = { ...LABELS, signal_no_trade: "Signal, no new trade" };

export function glyph(state) {
  return `<svg class="glyph" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${SVG[state] || SVG.no_signal}</svg>`;
}

export function labelFor(record) {
  if (record.state === "signal_no_trade" && record.label) return record.label;
  return LABELS[record.state] || record.state;
}
