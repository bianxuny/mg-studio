// 临时：按时刻截 39 表盘光束 画布  用法：node tools/_watch39.mjs <outPrefix> t1 t2 ... [--beam=colorful]
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const [prefix, ...rest] = process.argv.slice(2);
const beam = rest.find(x => x.startsWith('--beam='));
const fmt = rest.find(x => x.startsWith('--format='));
const ts = rest.filter(x => !x.startsWith('--beam=') && !x.startsWith('--format='));
const outDir = path.join(ROOT, 'exports', '39-watch-beam-表盘光束', 'frames');
fs.mkdirSync(outDir, { recursive: true });

await withServer(base => withPage(`${base}/projects/39-watch-beam-表盘光束/?t=0${beam ? '&' + beam : ''}${fmt ? '&format=' + fmt.split('=')[1] : ''}`, async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 90000 });
  await page.setViewport({ width: 1200, height: 1100, deviceScaleFactor: 1 });
  const el = await page.$('#mg-stage canvas');
  for (const t of ts.map(Number)) {
    await page.evaluate(tt => { window.renderAt(tt); }, t);
    const buf = await el.screenshot({ type: 'png' });
    const f = path.join(outDir, `${prefix}-t${String(t).replace('.', '_')}${beam ? '-' + beam.split('=')[1] : ''}${fmt ? '-' + fmt.split('=')[1] : ''}.png`);
    fs.writeFileSync(f, buf);
    console.log('✓', path.relative(ROOT, f));
  }
}));
