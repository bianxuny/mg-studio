import fs from 'node:fs';
import { withServer, withPage } from './lib/common.mjs';
const proj = encodeURI('projects/25-bone-bloom-branch-骨骼分支/');
await withServer(base => withPage(base + '/' + proj + 'test-rib.html', async page => {
  page.on('pageerror', e => console.log('[err]', e.message));
  page.on('console', m => { const t = m.text(); if (t.startsWith('[rib]')) console.log(t); });
  await page.waitForFunction('window.viewerReady === true', { timeout: 60000 });
  await new Promise(r => setTimeout(r, 1200));
  await page.screenshot({ path: '/tmp/rib-viewer.png' });
  console.log('hud:', await page.evaluate(() => document.getElementById('hud').textContent));
  // 切到「单根肋」看截面构造
  await page.click('#ui button[data-f="one"]');
  await new Promise(r => setTimeout(r, 900));
  await page.screenshot({ path: '/tmp/rib-viewer-one.png' });
  console.log('one:', await page.evaluate(() => document.getElementById('hud').textContent));
  await page.click('#ui button[data-m="wire"]');
  await page.click('#ui button[data-f="ribs"]');
  await new Promise(r => setTimeout(r, 1200));
  await page.screenshot({ path: '/tmp/rib-viewer-wire.png' });
  console.log('wire:', await page.evaluate(() => document.getElementById('hud').textContent));
}, { viewport: { width: 1400, height: 900 } }));
