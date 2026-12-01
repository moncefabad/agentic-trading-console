// Added by Moncef Abad, 2026. Evidence capture for the Phase 4 checkpoint.
// Needs the demo server on :8000 (and a local-mode server on :8001 for
// capture_build.js). Paths to Playwright and $SCRATCH are local; adjust them.
const { chromium } = require('/Users/moncefabad/personal-portfolio/node_modules/playwright');
const path = require('path');
const fs = require('fs');
const uri = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
const R = process.argv[2];
const pairs = ['SetupWarningLight', 'SetupFixAppliedLight', 'SetupValidationLight', 'StreamingLight', 'ResultsLight', 'RejectedDetailLight', 'ExecutedDetailLight', 'FilterRejectedLight', 'TableViewLight', 'InspectorLight', 'ZeroTradesLight', 'RiskGuardUnavailableLight', 'FailedToStartLight', 'ResultsDark', 'RejectedDetailDark', '390SetupLight', '390ResultsLight', '390RejectedDetailLight', '390MenuLight'];
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  for (const k of pairs) {
    const narrow = k.startsWith('390');
    const w = narrow ? 390 : 1440;
    const fig = uri(path.join(R, 'hifi', `Hifi${k}.png`));
    const bld = uri(path.join(R, 'build', `Build${k}.png`));
    await p.setViewportSize({ width: w * 2 + 96, height: 900 });
    await p.setContent(`<html><body style="margin:0;padding:24px;background:#E7EAEE;font:600 18px Inter,system-ui">
      <div style="display:flex;gap:48px;align-items:flex-start">
        <figure style="margin:0;width:${w}px"><figcaption style="margin-bottom:10px">Figma (design) · ${k}</figcaption><img src="${fig}" style="width:${w}px;display:block;box-shadow:0 0 0 1px #B6BDC6"></figure>
        <figure style="margin:0;width:${w}px"><figcaption style="margin-bottom:10px">Browser (build) · same seed and state</figcaption><img src="${bld}" style="width:${w}px;display:block;box-shadow:0 0 0 1px #B6BDC6"></figure>
      </div></body></html>`);
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(R, 'build', `Compare${k}.png`), fullPage: true });
    console.log('Compare' + k);
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
