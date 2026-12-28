// 临时：22 号项目定帧截图  用法：node tools/_v22.mjs 0 1.4 3.5
import fs from 'node:fs';
import { withServer, withPage } from './lib/common.mjs';
const times = process.argv.slice(2).map(Number);
const proj = encodeURI('projects/23-phantom-mask-歌剧魅影/');
await withServer(base => withPage(base + '/' + proj + '?t=0', async page => {
  page.on('console', m => console.log('[page]', m.text()));
  await page.waitForFunction('window.sceneReady === true', { timeout: 60000 });
  for (const t of times) {
    const d = await page.evaluate(t => { window.renderAt(t); return document.querySelector('#mg-stage canvas').toDataURL('image/png'); }, t);
    fs.writeFileSync(`/tmp/v23-${t}.png`, Buffer.from(d.split(',')[1], 'base64'));
  }
  const ms = await page.evaluate(() => { const s = performance.now(); for (let i = 0; i < 30; i++) window.renderAt(2 + i * 0.05); return (performance.now() - s) / 30; });
  console.log('avg frame', ms.toFixed(2), 'ms');
}, { viewport: { width: 1200, height: 1500 } }));
