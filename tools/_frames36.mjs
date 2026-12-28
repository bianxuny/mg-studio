// 临时：按时刻截 36 与鲨共舞 画布  用法：node tools/_frames36.mjs <prefix> t1 t2 ...
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const [prefix, ...ts] = process.argv.slice(2);
const outDir = path.join(ROOT, 'exports', '36-diver-shark-与鲨共舞', 'frames');
fs.mkdirSync(outDir, { recursive: true });

await withServer(base => withPage(`${base}/projects/36-diver-shark-与鲨共舞/?t=0`, async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 90000 });
  await page.evaluate(() => document.fonts.load('600 12px "IBM Plex Mono"'));
  for (const t of ts.map(Number)) {
    const d = await page.evaluate(tt => {
      window.renderAt(tt);
      const src = document.querySelector('#mg-stage canvas');
      const c = document.createElement('canvas');
      c.width = src.width; c.height = src.height;
      c.getContext('2d').drawImage(src, 0, 0);
      return c.toDataURL('image/png');
    }, t);
    const f = path.join(outDir, `${prefix}-t${String(t).replace('.', '_')}.png`);
    fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64'));
    console.log('✓', path.relative(ROOT, f));
  }
}));
