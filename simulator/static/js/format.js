// Number formatting for prices, values and percentages. Added by Moncef Abad, 2026.
// Negative values use a true minus (U+2212); changes always carry a sign.

export function money(value, cents = false) {
  const sign = value < 0 ? "−" : "";
  const digits = cents ? 2 : 0;
  const body = Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${sign}$${body}`;
}

export function signedMoney(value) {
  return (value > 0 ? "+" : "") + money(value);
}

export function pct(fraction, digits = 1) {
  return `${(fraction * 100).toFixed(digits)}%`;
}

export function num(value, digits = 2) {
  return value === null || value === undefined ? "—" : Number(value).toFixed(digits);
}

export function escapeHtml(text) {
  return String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
