// Day-state vocabulary: glyphs, labels, chart markers and filters.
// Added by Moncef Abad, 2026. Glyph shapes match the Figma "Glyph" component set.

const SVG = {
  warming_up: '<circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="1.6 2.2"/>',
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

export const FILTERS = [
  { key: "all", label: "All", test: () => true },
  { key: "trades", label: "Trades", test: (s) => s === "bought" || s === "sold" },
  { key: "rejected", label: "Rejected", test: (s) => s === "rejected" },
  { key: "signals", label: "Signals", test: (s) => s === "signal_no_trade" },
  { key: "problems", label: "Problems", test: (s) => PROBLEMS.has(s) },
];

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
