// 临时：截 35 蛋白小卡三方案静帧
// 用法：node tools/_preview35-schemes.mjs
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const ids = [
  ['s1', 'scheme1.png'],
  ['s2', 'scheme2.png'],
  ['s3', 'scheme3.png'],
  ['layers', 'layers.png'],
];
const outDir = path.join(ROOT, 'exports', '35-protein-hero-蛋白丝带', 'preview');
fs.mkdirSync(outDir, { recursive: true });

await withServer(base => withPage(`${base}/projects/35-protein-hero-蛋白丝带/schemes.html`, async page => {
  await page.waitForFunction('window.previewReady === true', { timeout: 60000 });
  await page.setViewport({ width: 640, height: 900, deviceScaleFactor: 1 });
  for (const [id, name] of ids) {
    const el = await page.$(`#${id}`);
    if (!el) { console.log('missing', id); continue; }
    const buf = await el.screenshot({ type: 'png' });
    const f = path.join(outDir, name);
    fs.writeFileSync(f, buf);
    console.log('✓', path.relative(ROOT, f));
  }
}, { viewport: { width: 640, height: 900 } }));
