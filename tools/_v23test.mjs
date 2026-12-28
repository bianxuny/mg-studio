import fs from 'node:fs';
import { withServer, withPage } from './lib/common.mjs';
const proj = encodeURI('projects/23-phantom-mask-歌剧魅影/test-mesh.html');
await withServer(base => withPage(base + '/' + proj, async (page) => {
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  page.on('console', m => m.type() === 'error' && console.log('[err]', m.text()));
  await new Promise(r => setTimeout(r, 1500));
  const d = await page.evaluate(() => document.querySelector('#stage').toDataURL('image/png'));
  fs.writeFileSync('/tmp/v23-test.png', Buffer.from(d.split(',')[1], 'base64'));
  console.log(await page.evaluate(() => document.querySelector('#hud').innerText));
}, { viewport: { width: 1200, height: 1500 } }));
