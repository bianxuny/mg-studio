import fs from 'node:fs';
import { withServer, withPage } from './lib/common.mjs';
const proj = encodeURI('projects/25-bone-bloom-branch-骨骼分支/');
await withServer(base => withPage(base + '/' + proj + 'test-rib.html', async page => {
  page.on('pageerror', e => console.log('[err]', e.message));
  page.on('console', m => { const t = m.text(); if (t.startsWith('[rib]')) console.log(t); });
  await page.waitForFunction('window.ribViewsReady === true', { timeout: 60000 });
  const d = await page.evaluate(() => document.querySelector('#c').toDataURL('image/png'));
  fs.writeFileSync('/tmp/rib-ortho.png', Buffer.from(d.split(',')[1], 'base64'));
  console.log('saved /tmp/rib-ortho.png');
}, { viewport: { width: 1500, height: 1180 } }));
