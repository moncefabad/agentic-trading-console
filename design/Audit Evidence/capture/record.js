// Added by Moncef Abad, 2026. Evidence capture for the Phase 4 checkpoint.
// Needs the demo server on :8000 (and a local-mode server on :8001 for
// capture_build.js). Paths to Playwright and $SCRATCH are local; adjust them.
const { chromium } = require('/Users/moncefabad/personal-portfolio/node_modules/playwright');
const out = process.argv[2];
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: out, size: { width: 1440, height: 900 } } });
  const p = await ctx.newPage();
  const t0 = Date.now(); const mark = (m) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's ' + m);
  const pause = (ms) => p.waitForTimeout(ms);
  await p.goto('http://127.0.0.1:8000/'); mark('setup with warning'); await pause(4500);
  await p.hover('#prerun'); await pause(2000);
  await p.getByRole('button', { name: 'Set quantity to 66' }).click(); mark('fix applied'); await pause(3500);
  await p.click('#sim_days', { clickCount: 3 }); await p.keyboard.type('500', { delay: 120 });
  await p.click('#sim_seed'); await p.keyboard.type('2', { delay: 120 }); await pause(1200);
  await p.click('#run-btn'); mark('running');
  await p.waitForFunction(() => window.__sim && window.__sim.summary, null, { timeout: 90000 }); mark('results'); await pause(5000);
  await p.waitForSelector('#price-plot .scatterlayer .trace path.point');
  const pt = await p.evaluate(() => { const gd = document.getElementById('price-plot'); const ti = gd.data.findIndex(t => t.name === 'Rejected'); const i = gd.data[ti].x.indexOf(281); const xa = gd._fullLayout.xaxis, ya = gd._fullLayout.yaxis; const box = gd.querySelector('.nsewdrag').getBoundingClientRect(); return { x: box.left + xa.l2p(gd.data[ti].x[i]), y: box.top + ya.l2p(gd.data[ti].y[i]) }; });
  await p.mouse.move(pt.x - 160, pt.y + 60, { steps: 10 }); await p.mouse.move(pt.x, pt.y, { steps: 25 }); await pause(1500);
  await p.mouse.click(pt.x, pt.y); mark('rejected detail'); await pause(6500);
  await p.click('#dtab-a2a'); mark('A2A messages'); await pause(5000);
  await p.click('#dtab-raw'); await pause(3000);
  await p.click('#dtab-decision'); await pause(1500);
  await p.click('#detail-back'); await pause(1500);
  await p.click('[data-filter="rejected"]'); mark('rejected filter'); await pause(4000);
  await p.click('[data-filter="all"]'); await p.click('#view-table'); mark('table view'); await pause(4500);
  await p.click('#view-chart'); await pause(1000);
  await p.click('#edit-btn').catch(() => p.getByRole('button', { name: 'Edit settings' }).click()); await pause(1500);
  await p.click('details.advanced summary').catch(() => {}); await pause(800);
  await p.fill('#alphabot_trade_qty', '100'); await p.fill('#sim_seed', '1234');
  await p.fill('#simulate_riskguard_outage_from_day', '88'); await pause(1500);
  await p.click('#run-btn'); mark('outage run');
  await p.waitForFunction(() => window.__sim && window.__sim.summary && window.__sim.summary.state === 'completed_with_errors', null, { timeout: 90000 }); await pause(4500);
  await p.click('[data-filter="problems"]'); mark('outage problems'); await pause(5500);
  mark('end'); await ctx.close(); await b.close();
  console.log('video', await p.video().path());
})().catch(e => { console.error(e); process.exit(1); });
