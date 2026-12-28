import fs from 'node:fs';
import { withServer, withPage } from './lib/common.mjs';
const proj = encodeURI('projects/27-cancer-bloom-癌症/');
await withServer(base => withPage(base + '/' + proj + 'timing.html', async page => {
  page.on('pageerror', e => console.log('[err]', e.message));
  await new Promise(r => setTimeout(r, 700));
  const n = await page.evaluate(() => document.querySelectorAll('.card').length);
  console.log('[cards]', n);
  fs.writeFileSync('/tmp/v27-timing.png', await page.screenshot({ type: 'png', fullPage: true }));
}, { viewport: { width: 1280, height: 900 } }));
