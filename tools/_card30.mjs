// 临时：按时刻截 30 深潜小卡 画布  用法：node tools/_card30.mjs <outPrefix> t1 t2 ...
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const [prefix, ...ts] = process.argv.slice(2);
const outDir = path.join(ROOT, 'exports', '30-dive-card-深潜小卡', 'frames');
fs.mkdirSync(outDir, { recursive: true });

await withServer(base => withPage(`${base}/projects/30-dive-card-深潜小卡/?t=0`, async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 90000 });
  await page.setViewport({ width: 1180, height: 1480, deviceScaleFactor: 1 });
  const el = await page.$('#mg-stage canvas');
  for (const t of ts.map(Number)) {
    await page.evaluate(tt => { window.renderAt(tt); }, t);
    const buf = await el.screenshot({ type: 'png' });
    const f = path.join(outDir, `${prefix}-t${String(t).replace('.', '_')}.png`);
    fs.writeFileSync(f, buf);
    console.log('✓', path.relative(ROOT, f));
  }
}, { viewport: { width: 1180, height: 1480 } }));
