// Price and portfolio charts. Plotly (basic bundle) loads only when results render.
// Added by Moncef Abad, 2026. Styling comes from CSS tokens so light/dark both work.
import { money } from "./format.js";
import { MARKERS, LEGEND_LABEL } from "./states.js";
import { dayTicks, valueAxis, priceAxisValues } from "./axes.js";

const PLOTLY_URL = "https://cdn.plot.ly/plotly-basic-3.0.1.min.js";
const PLOTLY_SRI = "sha384-f7DYOxgF8vFtWQJTH76yjeKSWvD1nr0M+XqZKbw8A11Af7XsTqZmRBvxrUcTgYW9";
let loading = null;

export function loadPlotly() {
  if (window.Plotly) return Promise.resolve(window.Plotly);
  loading ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = PLOTLY_URL;
    s.integrity = PLOTLY_SRI;
    s.crossOrigin = "anonymous";
    s.onload = () => resolve(window.Plotly);
    s.onerror = () => reject(new Error("Couldn't load the charting library."));
    document.head.append(s);
  });
  return loading;
}

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function baseLayout(total, yTitle, width = 900) {
  const muted = css("--text-secondary");
  const n = Math.max(2, total);
  const pad = Math.max(1, n * 0.03);
  const xt = dayTicks(n, width < 520 ? 2 : 5);
  return {
    margin: { l: 56, r: 30, t: 8, b: 36 },
    paper_bgcolor: css("--bg-surface"),
    plot_bgcolor: css("--bg-plot"),
    font: { family: css("--font-ui"), size: 12, color: muted },
    showlegend: false,
    hovermode: "closest",
    hoverlabel: { bgcolor: css("--bg-surface"), bordercolor: css("--border-strong"), font: { color: css("--text-primary"), family: css("--font-ui"), size: 12 } },
    xaxis: { range: [1 - pad, n + pad], showgrid: false, zeroline: false, ticks: "", fixedrange: true, color: muted, tickangle: 0, ticklabelstandoff: 8, tickmode: "array", tickvals: xt, ticktext: xt.map((d) => `Day ${d}`) },
    yaxis: { gridcolor: css("--chart-grid"), zeroline: false, ticks: "", fixedrange: true, color: muted, title: { text: yTitle } },
    shapes: [],
    annotations: [],
  };
}

const CONFIG = { displayModeBar: false, responsive: true, scrollZoom: false };

function selectedAnnotation(day, text) {
  return {
    x: day, y: 1, xref: "x", yref: "paper", yanchor: "top", xanchor: "left", xshift: 6, text: ` ${text} `, showarrow: false,
    bgcolor: css("--text-primary"), font: { color: css("--text-inverse"), family: css("--font-ui"), size: 11 }, borderpad: 2,
  };
}

function crosshair(day) {
  return { type: "line", x0: day, x1: day, xref: "x", y0: 0, y1: 1, yref: "paper", line: { color: css("--text-primary"), width: 1 }, opacity: 0.55 };
}

// Price chart: price, both SMAs, size cap line, one trace per decision state, halo for legibility.
export async function renderPrice(el, { records, params, total, selected, dim = null }, onPick, onHover = null) {
  const Plotly = await loadPlotly();
  const days = records.map((r) => r.day);
  const cap = params.riskguard_max_pos_size / params.alphabot_trade_qty;
  const line = (y, color, dash, name, width = 1.6) => ({ x: days, y, type: "scatter", mode: "lines", name, line: { color: css(color), width, dash }, customdata: days, hovertemplate: `Day %{x} · ${name} %{y:$,.2f}<extra></extra>`, connectgaps: false });
  const traces = [
    line(records.map((r) => r.sma_long), "--chart-sma-long", "longdash", `SMA ${params.alphabot_long_sma}`, 1.4),
    line(records.map((r) => r.sma_short), "--chart-sma-short", "dash", `SMA ${params.alphabot_short_sma}`, 1.4),
    line(records.map((r) => r.price), "--chart-price", "solid", "Price", 1.75),
  ];
  const marked = records.filter((r) => MARKERS[r.state]);
  traces.push({ x: marked.map((r) => r.day), y: marked.map((r) => r.price), type: "scatter", mode: "markers", hoverinfo: "skip", marker: { size: 20, color: css("--bg-plot") }, name: "halo" });
  for (const [state, m] of Object.entries(MARKERS)) {
    const pts = marked.filter((r) => r.state === state);
    if (!pts.length) continue;
    traces.push({
      x: pts.map((r) => r.day), y: pts.map((r) => r.price), type: "scatter", mode: "markers", name: LEGEND_LABEL[state],
      customdata: pts.map((r) => r.day), text: pts.map((r) => `${r.title}`),
      hovertemplate: `Day %{x} · %{text}<extra></extra>`,
      marker: { symbol: m.symbol, size: m.size, color: css(m.color), opacity: dim ? pts.map((r) => (dim(r) ? 1 : 0.18)) : 1, line: { color: m.open ? css(m.color) : css("--bg-plot"), width: m.open ? 2 : 1 } },
    });
  }
  const layout = baseLayout(total, "", el.clientWidth);
  layout.yaxis.tickprefix = "$";
  layout.yaxis.tickformat = ",.0f";
  const py = valueAxis(priceAxisValues(records.flatMap((r) => [r.price, r.sma_short, r.sma_long]), cap));
  Object.assign(layout.yaxis, { range: py.range, tickmode: "array", tickvals: py.ticks, ticktext: py.ticks.map((t) => money(t, !Number.isInteger(t))) });
  layout.shapes.push({ type: "line", xref: "paper", x0: 0, x1: 1, y0: cap, y1: cap, line: { color: css("--chart-limit"), width: 1.5, dash: "dash" } });
  const sel = records.find((r) => r.day === selected);
  if (sel) {
    layout.shapes.push(crosshair(sel.day));
    traces.push({ x: [sel.day], y: [sel.price], type: "scatter", mode: "markers", hoverinfo: "skip", marker: { symbol: "circle-open", size: 26, color: css("--text-primary"), line: { width: 2, color: css("--text-primary") } }, name: "selected" });
    layout.annotations.push(selectedAnnotation(sel.day, `Day ${sel.day} · ${sel.label}`));
  }
  layout.autosize = true;
  await Plotly.react(el, traces, layout, CONFIG);
  if (el.offsetParent !== null) Plotly.Plots.resize(el);
  if (!el.dataset.bound) {
    el.on("plotly_click", (ev) => { const p = ev.points && ev.points[0]; if (p && p.customdata) onPick(Number(p.customdata), p.data.mode === "markers"); });
    if (onHover) {
      el.on("plotly_hover", (ev) => { const p = ev.points && ev.points[0]; if (p && p.customdata && p.data.mode === "markers") onHover(Number(p.customdata)); });
      el.on("plotly_unhover", () => onHover(null));
    }
    el.dataset.bound = "1";
  }
}

// Portfolio value with holding periods shaded and the selected day marked.
export async function renderValue(el, { records, total, selected }, onPick) {
  const Plotly = await loadPlotly();
  const days = records.map((r) => r.day);
  const values = records.map((r) => r.portfolio_after.value);
  const traces = [{ x: days, y: values, type: "scatter", mode: "lines", line: { color: css("--chart-price"), width: 1.75 }, customdata: days, hovertemplate: "Day %{x} · %{y:$,.0f} (simulated)<extra></extra>", name: "Total value" }];
  const layout = baseLayout(total, "", el.clientWidth);
  layout.margin.l = 72;
  layout.yaxis.tickprefix = "$";
  layout.yaxis.tickformat = ",.0f";
  const vy = valueAxis(values, 3);
  Object.assign(layout.yaxis, { range: vy.range, tickmode: "array", tickvals: vy.ticks, ticktext: vy.ticks.map((t) => money(t)) });
  let start = null;
  records.forEach((r, i) => {
    const holding = r.portfolio_after.shares > 0;
    if (holding && start === null) start = r.day;
    if ((!holding || i === records.length - 1) && start !== null) {
      layout.shapes.push({ type: "rect", xref: "x", yref: "paper", x0: start, x1: holding ? r.day : r.day - 1, y0: 0, y1: 1, fillcolor: css("--bg-selected"), line: { width: 0 }, layer: "below" });
      start = null;
    }
  });
  const sel = records.find((r) => r.day === selected);
  if (sel) {
    layout.shapes.push(crosshair(sel.day));
    traces.push({ x: [sel.day], y: [sel.portfolio_after.value], type: "scatter", mode: "markers", hoverinfo: "skip", marker: { size: 10, color: css("--text-primary"), line: { color: css("--bg-plot"), width: 2 } } });
    layout.annotations.push(selectedAnnotation(sel.day, `Day ${sel.day} · ${money(sel.portfolio_after.value)}`));
  }
  layout.autosize = true;
  await Plotly.react(el, traces, layout, CONFIG);
  if (el.offsetParent !== null) Plotly.Plots.resize(el);
  if (!el.dataset.bound) {
    el.on("plotly_click", (ev) => { const p = ev.points && ev.points[0]; if (p && p.customdata) onPick(Number(p.customdata), false); });
    el.dataset.bound = "1";
  }
}
