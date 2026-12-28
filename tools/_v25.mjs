// 临时：19 号胸廓定帧截图  用法：node tools/_v19.mjs 0 3.7 [--zoom] [v=ribs2]
import fs from 'node:fs';
import { withServer, withPage } from './lib/common.mjs';
const argv = process.argv.slice(2);
const zoom = argv.includes('--zoom');
const q = argv.find(a => /^[a-z]+=/.test(a)) || '';
const times = argv.filter(a => !a.startsWith('--') && !/^[a-z]+=/.test(a)).map(Number);
const proj = encodeURI('projects/25-bone-bloom-branch-骨骼分支/');
const vp = zoom ? { width: 2400, height: 3000 } : { width: 1200, height: 1500 };
await withServer(base => withPage(base + '/' + proj + '?t=0' + (q ? '&' + q : ''), async page => {
  page.on('pageerror', e => console.log('[err]', e.message));
  page.on('console', m => { const x = m.text(); if (x.includes('[branch]') || x.includes('[leg-bloom]')) console.log(x); });
  await page.waitForFunction('window.sceneReady === true', { timeout: 60000 });
  const st = await page.evaluate(() => window.__branchStats || null);
  if (st) console.log('[branch]', JSON.stringify(st));
  for (const t of times) {
    const d = await page.evaluate(t => { window.renderAt(t); return document.querySelector('#mg-stage canvas').toDataURL('image/png'); }, t);
    const f = `/tmp/v25-${t}${zoom ? '-z' : ''}.png`;
    fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64'));
    if (zoom) {
      await page.screenshot({ path: `/tmp/v25-${t}-crop.png`, clip: { x: 780, y: 1150, width: 860, height: 780 } });
    }
  }
  const ms = await page.evaluate(() => { const s = performance.now(); for (let i = 0; i < 30; i++) window.renderAt(7.2 + i * 0.05); return (performance.now() - s) / 30; });
  console.log('avg frame', ms.toFixed(2), 'ms');
}, { viewport: vp }));
