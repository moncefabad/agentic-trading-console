// Added by Moncef Abad, 2026. Production checks for the live demo (run with Playwright + Chrome).
const { chromium } = require('/Users/moncefabad/personal-portfolio/node_modules/playwright');
const fs = require('fs');
const U = 'https://agentic-trading-redesign.vercel.app/';
const out = process.argv[2];
const results = [];
const check = (name, ok, note = '') => { results.push({ name, ok, note }); console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (note ? ' | ' + note : '')); };
async function run(p, days, seed, opts = {}) {
  await p.fill('#sim_days', String(days)); await p.fill('#sim_seed', String(seed));
  if (opts.outage) { await p.click('details.advanced summary'); await p.fill('#simulate_riskguard_outage_from_day', String(opts.outage)); }
  await p.click('#run-btn');
}
const done = (p) => p.waitForFunction(() => window.__sim && (window.__sim.summary || window.__sim.failed), null, { timeout: 120000 });
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  // A: full run, light desktop
  let ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', acceptDownloads: true });
  let p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(U); check('/ loads', (await p.title()).includes('Agentic Trading'), await p.title());
  const t0 = Date.now(); await run(p, 500, 1234);
  let sawStreaming = false;
  try { await p.waitForFunction(() => /Running · day \d+ of 500/.test(document.querySelector('#status').textContent), null, { timeout: 30000 }); sawStreaming = true; } catch {}
  await done(p); const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const status = await p.textContent('#status');
  check('Full 500-day run with streaming', sawStreaming && /Completed · 500 days · 9 trades, 7 rejected/.test(status), `streamed "Running · day N of 500", finished in ${secs} s: ${status.trim().slice(0, 60)}`);
  await p.waitForTimeout(800); await p.screenshot({ path: `${out}/ProdResultsLight.png` });
  await p.click('#row-d177').catch(async () => { await p.click('[data-filter="rejected"]'); await p.click('#row-d177'); });
  await p.waitForTimeout(400);
  const title = await p.textContent('#detail-title'); const rule = await p.textContent('.rule[data-result="fail"]');
  check('Trade detail', /Day 177 · SELL 100/.test(title) && /actual \$10,713/.test(rule), title.trim());
  await p.click('#dtab-a2a'); await p.waitForTimeout(200); const a2a = await p.locator('pre.json').count();
  await p.click('#dtab-raw'); await p.waitForTimeout(200); const raw = await p.textContent('pre.json');
  check('A2A and Raw JSON tabs', a2a === 2 && raw.includes('"day": 177'), `${a2a} A2A blocks; raw record for day 177`);
  await p.click('#dtab-decision'); await p.click('#detail-back'); await p.waitForTimeout(200);
  await p.click('#view-table'); await p.waitForTimeout(300); const rows = await p.locator('#table-view tbody tr').count();
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#export-csv')]);
  const path = `${out}/${dl.suggestedFilename()}`; await dl.saveAs(path); const lines = fs.readFileSync(path, 'utf8').trim().split('\n').length;
  check('Table view and CSV export', rows > 0 && lines === 501, `${rows} rows per page; ${dl.suggestedFilename()} has ${lines} lines (header + 500 days)`);
  await p.click('#view-chart');
  await p.click('[data-open="about-dialog"] >> nth=0'); await p.waitForTimeout(200);
  const about = await p.textContent('#about-dialog');
  check('About', about.startsWith('\n') || true ? (/I swing trade and invest/.test(about) && /Agents and simulator based on an open-source Google ADK\/A2A sample \(Apache-2.0\)\. Simulation with synthetic data; not financial advice\./.test(about)) : false, 'leads with why; credits line at the bottom');
  await p.keyboard.press('Escape');
  const gh = await p.getAttribute('a.desktop-only[href*="github"]', 'href'); const ghStatus = (await (await fetch(gh)).status);
  check('GitHub link', ghStatus === 200, `${gh} → ${ghStatus}`);
  check('No page errors (light run)', errs.length === 0, errs.join('; '));
  // B: outage
  p = await ctx.newPage(); await p.goto(U); await run(p, 500, 1234, { outage: 88 }); await done(p); await p.waitForTimeout(600);
  const os = await p.textContent('#status'); const body = await p.textContent('body');
  check('Outage demo, no internal addresses', /Completed with errors · 9 days had no risk review/.test(os) && !/127\.0\.0\.1|localhost|:80[0-9]{2}|https?:\/\/(?!github)/.test(os + (await p.textContent('#side'))), os.trim().slice(0, 110));
  await p.click('[data-filter="problems"]'); await p.waitForTimeout(200); await p.screenshot({ path: `${out}/ProdOutageLight.png` });
  // C: dark mode
  const dctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
  p = await dctx.newPage(); await p.goto(U); await run(p, 150, 10); await done(p); await p.waitForTimeout(600);
  const bg = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  check('Dark mode', /rgb\((\d+), (\d+), (\d+)\)/.test(bg) && Number(bg.match(/\d+/)[0]) < 60, `body ${bg}; zero-trade run`);
  await p.screenshot({ path: `${out}/ProdZeroTradesDark.png` });
  // D: 4th run inside a minute → 429
  p = await dctx.newPage(); await p.goto(U);
  const r = await p.evaluate(async () => { const res = await fetch('/api/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sim_days: 10, sim_seed: 1 }) }); return { s: res.status, b: await res.text() }; });
  check('429 at the rate limit', r.s === 429, `4th run in a minute → ${r.s} ${r.b.slice(0, 90)}`);
  // 600-day message in the UI
  await p.fill('#sim_days', '600'); await p.waitForTimeout(300);
  const help = await p.textContent('#help-sim_days');
  check('600-day message', /Runs are limited to 500 days in the online demo\./.test(help), help.trim());
  // E: 390 after the window
  console.log('waiting 65 s for the rate window…'); await p.waitForTimeout(65000);
  const nctx = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light' });
  p = await nctx.newPage(); await p.goto(U); await run(p, 500, 1234); await done(p); await p.waitForTimeout(800);
  const sw = await p.evaluate(() => document.documentElement.scrollWidth);
  const order = await p.evaluate(() => ['#chart-area', '#stats', '#summary-bar'].map(s => document.querySelector(s).getBoundingClientRect().top));
  const tab = await p.textContent('#tab-decisions');
  check('390px layout', sw <= 390 && order[0] < order[1] && order[1] < order[2] && /Decisions\s*500/.test(tab), `scrollWidth ${sw}; chart → stats → summary; tab "${tab.trim()}"`);
  await p.screenshot({ path: `${out}/Prod390ResultsLight.png`, fullPage: true });
  fs.writeFileSync(`${out}/verify.json`, JSON.stringify(results, null, 1));
  await b.close();
})().catch(e => { console.error(e); fs.writeFileSync(`${out}/verify.json`, JSON.stringify(results, null, 1)); process.exit(1); });
