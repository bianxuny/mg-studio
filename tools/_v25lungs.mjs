import { withServer, withPage } from './lib/common.mjs';
const proj = encodeURI('projects/25-bone-bloom-branch-骨骼分支/');
await withServer(base => withPage(base + '/' + proj + 'test-rib.html?asset=lungs', async page => {
  page.on('pageerror', e => console.log('[err]', e.message));
  await page.waitForFunction('window.viewerReady === true', { timeout: 60000 });
  await new Promise(r => setTimeout(r, 1000));
  console.log('[hud]', await page.evaluate(() => document.getElementById('hud').textContent));
  const buf = await page.screenshot({ type: 'png' });
  (await import('node:fs')).writeFileSync('/tmp/lungs-viewer.png', buf);
}, { viewport: { width: 1200, height: 860 } }));
