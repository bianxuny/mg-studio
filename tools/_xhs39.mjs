// 临时：按时刻截 39 表盘光束（小红书首图 / 封面画幅），直接取画布原分辨率 PNG
// 用法：node tools/_xhs39.mjs <outPrefix> t1 t2 ... [--format=xhs]
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const [prefix, ...rest] = process.argv.slice(2);
const fmtArg = rest.find(x => x.startsWith('--format='));
const fmt = fmtArg ? fmtArg.slice(9) : 'xhs';
const ts = rest.filter(x => !x.startsWith('--format='));
const outDir = path.join(ROOT, 'exports', '39-watch-beam-表盘光束', 'frames');
fs.mkdirSync(outDir, { recursive: true });

await withServer(base => withPage(`${base}/projects/39-watch-beam-表盘光束/?t=0&format=${fmt}`, async page => {
  await page.setViewport({ width: 1500, height: 1900, deviceScaleFactor: 1 });
  await page.waitForFunction('window.sceneReady === true', { timeout: 90000 });
  for (const t of ts.map(Number)) {
    const data = await page.evaluate(tt => { window.renderAt(tt); return document.querySelector('#mg-stage canvas').toDataURL('image/png'); }, t);
    const f = path.join(outDir, `${prefix}-t${String(t).replace('.', '_')}-${fmt}.png`);
    fs.writeFileSync(f, Buffer.from(data.split(',')[1], 'base64'));
    console.log('✓', path.relative(ROOT, f));
  }
}, { viewport: { width: 1500, height: 1900 } }));
