// 29 肺扫描：单帧全尺寸截图  node tools/_v29.mjs 2.0 5.6 9.7
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';
const times = process.argv.slice(2).map(Number);
const name = '29-lungs-scan-肺扫描';
const outDir = path.join(ROOT, 'exports', name, 'frames');
fs.mkdirSync(outDir, { recursive: true });
await withServer(base => withPage(`${base}/projects/${name}/?t=0`, async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 60000 });
  for (const t of times) {
    const data = await page.evaluate(t => {
      window.renderAt(t);
      return document.querySelector('#mg-stage canvas').toDataURL('image/png');
    }, t);
    const f = path.join(outDir, `full-${t}.png`);
    fs.writeFileSync(f, Buffer.from(data.split(',')[1], 'base64'));
    console.log('✓', path.relative(ROOT, f));
  }
}));
