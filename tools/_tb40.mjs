// 临时：按时刻截 40 触控条光束（画布原分辨率 PNG）
// 用法：node tools/_tb40.mjs <outPrefix> t1 t2 ... [--format=touchbar]
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const [prefix, ...rest] = process.argv.slice(2);
const fmtArg = rest.find(x => x.startsWith('--format='));
const fmt = fmtArg ? fmtArg.slice(9) : '';
const ts = rest.filter(x => !x.startsWith('--format='));
const outDir = path.join(ROOT, 'exports', '40-touchbar-beam-触控条光束', 'frames');
fs.mkdirSync(outDir, { recursive: true });

await withServer(base => withPage(`${base}/projects/40-touchbar-beam-触控条光束/?t=0${fmt ? `&format=${fmt}` : ''}`, async page => {
  await page.setViewport({ width: 2300, height: 1300, deviceScaleFactor: 1 });
  await page.waitForFunction('window.sceneReady === true', { timeout: 90000 });
  for (const t of ts.map(Number)) {
    const data = await page.evaluate(tt => { window.renderAt(tt); return document.querySelector('#mg-stage canvas').toDataURL('image/png'); }, t);
    const f = path.join(outDir, `${prefix}-t${String(t).replace('.', '_')}.png`);
    fs.writeFileSync(f, Buffer.from(data.split(',')[1], 'base64'));
    console.log('✓', path.relative(ROOT, f));
  }
}, { viewport: { width: 2300, height: 1300 } }));
