// Explicit axis ticks so every run gets clean, predictable labels.
// Added by Moncef Abad, 2026. Pure functions: tested in tests/js/axes.test.mjs.

// Smallest "nice" step (1, 2, 2.5 or 5 × 10^k) that is at least raw.
export function niceStep(raw) {
  if (!(raw > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= raw - 1e-9) return m * p;
  return 10 * p;
}

// Day 1, then multiples of a nice step, ending on the last day when there's room.
export function dayTicks(total, target = 5) {
  if (total <= 1) return [1];
  const step = Math.max(1, Math.round(niceStep(total / target)));
  const ticks = [1];
  for (let d = step; d <= total; d += step) if (d > 1) ticks.push(d);
  const last = ticks[ticks.length - 1];
  if (last !== total && total - last >= step / 2) ticks.push(total);
  return ticks;
}

// Padded range rounded to a clean step, covering every value given.
export function valueAxis(values, target = 6) {
  const v = values.filter((x) => Number.isFinite(x));
  if (!v.length) return { range: [0, 1], ticks: [0, 1] };
  let lo = Math.min(...v), hi = Math.max(...v);
  if (hi === lo) { lo -= Math.abs(lo) * 0.01 || 1; hi += Math.abs(hi) * 0.01 || 1; }
  const pad = (hi - lo) * 0.04;
  const step = niceStep((hi - lo + 2 * pad) / target);
  const start = Math.floor((lo - pad) / step) * step;
  const end = Math.ceil((hi + pad) / step) * step;
  const ticks = [];
  for (let t = start; t <= end + step / 1e6; t += step) ticks.push(Math.round(t * 100) / 100);
  return { range: [start, end], ticks };
}

// The size cap joins the price range only when it's close enough to read;
// a cap far above every price would flatten the chart.
export function priceAxisValues(prices, cap) {
  const finite = prices.filter((x) => Number.isFinite(x));
  if (!finite.length || !(cap > 0)) return finite;
  const hi = Math.max(...finite), lo = Math.min(...finite);
  return cap <= hi + (hi - lo) * 1.5 && cap >= lo - (hi - lo) * 1.5 ? [...finite, cap] : finite;
}
