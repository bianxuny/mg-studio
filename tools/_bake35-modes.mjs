// 烘焙 proteinbase hero 三层纯态静帧：ASCII / Sketch / Ribbon
// → projects/35-protein-hero-蛋白丝带/assets/modes/
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const NAME = '35-protein-hero-蛋白丝带';
const OUT = path.join(ROOT, 'projects', NAME, 'assets', 'modes');
fs.mkdirSync(OUT, { recursive: true });

const MODES = [
  ['ascii', 0],
  ['sketch', 1],
  ['ribbon', 2],
];
// 用旋转中段姿态（与 schemes 里 f_180 同刻）
const T = 6.0;
const INTRO = 2;

await withServer(base => withPage(`${base}/projects/${encodeURIComponent(NAME)}/bake.html?w=635&h=400&pr=2`, async page => {
  await page.waitForFunction('window.__ready === true || window.__error', { timeout: 60000 });
  const err = await page.evaluate(() => window.__error || null);
  if (err) throw new Error(err);
  for (const [name, mode] of MODES) {
    const url = await page.evaluate((t, intro, q, mode) => window.__bake.frame(t, intro, q, mode), T, INTRO, 0.9, mode);
    const buf = Buffer.from(url.split(',')[1], 'base64');
    const f = path.join(OUT, `${name}.webp`);
    fs.writeFileSync(f, buf);
    console.log('✓', path.relative(ROOT, f), `${(buf.length / 1024).toFixed(0)} KB`);
  }
}, { viewport: { width: 1400, height: 900 } }));
