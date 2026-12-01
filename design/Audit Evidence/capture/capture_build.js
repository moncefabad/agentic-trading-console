// Added by Moncef Abad, 2026. Evidence capture for the Phase 4 checkpoint.
// Needs the demo server on :8000 (and a local-mode server on :8001 for
// capture_build.js). Paths to Playwright and $SCRATCH are local; adjust them.
const { chromium } = require('/Users/moncefabad/personal-portfolio/node_modules/playwright');
const out = process.argv[2];
const D = 'http://127.0.0.1:8000/', L = 'http://127.0.0.1:8001/';
async function setRun(p, days, seed, opts = {}) {
  await p.fill('#sim_days', String(days)); await p.fill('#sim_seed', String(seed));
  if (opts.outage) { await p.click('details.advanced summary'); await p.fill('#simulate_riskguard_outage_from_day', String(opts.outage)); }
  await p.click('#run-btn');
  if (opts.until) { await p.waitForFunction((n) => window.__sim && window.__sim.records.length >= n, opts.until, { timeout: 60000 }); return; }
  await p.waitForFunction(() => window.__sim && window.__sim.summary, null, { timeout: 90000 }); await p.waitForTimeout(900);
}
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const ctx = async (w, h, scheme = 'light') => (await b.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, deviceScaleFactor: 1 })).newPage();
  const shot = async (p, name) => { await p.screenshot({ path: `${out}/${name}.png`, fullPage: true }); console.log('saved', name); };
  let p = await ctx(1440, 900); await p.goto(D); await p.waitForTimeout(500); await shot(p, 'BuildSetupWarningLight');
  await p.getByRole('button', { name: 'Set quantity to 66' }).click(); await p.waitForTimeout(300); await shot(p, 'BuildSetupFixAppliedLight');
  p = await ctx(1440, 900); await p.goto(D); await p.fill('#alphabot_trade_qty', '0'); await p.fill('#alphabot_short_sma', '40'); await p.waitForTimeout(400); await shot(p, 'BuildSetupValidationLight');
  p = await ctx(1440, 900); await p.goto(D); await setRun(p, 500, 1234, { until: 143 }); await shot(p, 'BuildStreamingLight');
  p = await ctx(1440, 900); await p.goto(D); await setRun(p, 500, 1234); await shot(p, 'BuildResultsLight');
  await p.click('#row-d177'); await p.waitForTimeout(500); await shot(p, 'BuildRejectedDetailLight');
  await p.click('#dtab-a2a'); await p.waitForTimeout(300); await shot(p, 'BuildInspectorLight');
  await p.click('#dtab-decision'); await p.click('#detail-back'); await p.waitForTimeout(300);
  await p.waitForSelector('[data-filter="rejected"]'); await p.click('[data-filter="rejected"]'); await p.waitForTimeout(300); await shot(p, 'BuildFilterRejectedLight');
  await p.click('[data-filter="all"]'); await p.click('#view-table'); await p.waitForTimeout(200); await p.evaluate(() => { window.__sim.selected = 177; }); await p.click('#row-d177'); await p.click('#detail-back'); await p.waitForTimeout(400); await shot(p, 'BuildTableViewLight');
  p = await ctx(1440, 900); await p.goto(D); await setRun(p, 500, 1234); await p.evaluate(() => { const r = window.__sim.records.find(x => x.day === 38); }); await p.click('[data-filter="trades"]'); await p.click('#row-d38'); await p.waitForTimeout(500); await shot(p, 'BuildExecutedDetailLight');
  p = await ctx(1440, 900); await p.goto(D); await setRun(p, 150, 10); await shot(p, 'BuildZeroTradesLight');
  p = await ctx(1440, 900); await p.goto(D); await setRun(p, 500, 1234, { outage: 88 }); await p.click('[data-filter="problems"]'); await p.waitForTimeout(300); await shot(p, 'BuildRiskGuardUnavailableLight');
  p = await ctx(1440, 900); await p.goto(L); await p.getByRole('button', { name: 'Set quantity to 66' }).click(); await p.click('#run-btn'); await p.waitForSelector('#failed:not([hidden])'); await p.waitForTimeout(300); await shot(p, 'BuildFailedToStartLight');
  for (const [name, fn] of [['Results', async (q) => {}], ['RejectedDetail', async (q) => { await q.click('#row-d177'); await q.waitForTimeout(500); }]]) { const q = await ctx(1440, 900, 'dark'); await q.goto(D); await setRun(q, 500, 1234); await fn(q); await shot(q, `Build${name}Dark`); }
  p = await ctx(390, 844); await p.goto(D); await p.waitForTimeout(400); await shot(p, 'Build390SetupLight');
  await setRun(p, 500, 1234); await shot(p, 'Build390ResultsLight');
  await p.click('#tab-decisions'); await p.click('#row-d177'); await p.waitForTimeout(500); await shot(p, 'Build390RejectedDetailLight');
  p = await ctx(390, 844); await p.goto(D); await p.getByRole('button', { name: 'Menu' }).click(); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/Build390MenuLight.png` }); console.log('saved Build390MenuLight');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
