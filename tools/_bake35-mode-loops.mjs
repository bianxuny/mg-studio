// 烘焙 ASCII / Sketch / Ribbon 三套循环帧（同姿态时钟，可无缝切 tab）
// → projects/35-protein-hero-蛋白丝带/assets/modes/{ascii,sketch,ribbon}/f_XXX.webp
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT, args } from './lib/common.mjs';

const a = args();
const FPS = Number(a.fps || 30);
const DUR = Number(a.dur || 10);
const Q = Number(a.q || 0.82);
const NAME = '35-protein-hero-蛋白丝带';
const COUNT = Math.round(FPS * DUR);
const MODES = [
  ['ascii', 0],
  ['sketch', 1],
  ['ribbon', 2],
];

const baseOut = path.join(ROOT, 'projects', NAME, 'assets', 'modes');
for (const [name] of MODES) {
  const dir = path.join(baseOut, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

const t0 = Date.now();
await withServer(base => withPage(`${base}/projects/${encodeURIComponent(NAME)}/bake.html?w=635&h=400&pr=2`, async page => {
  await page.waitForFunction('window.__ready === true || window.__error', { timeout: 60000 });
  const err = await page.evaluate(() => window.__error || null);
  if (err) throw new Error(err);

  for (const [name, mode] of MODES) {
    let total = 0;
    const dir = path.join(baseOut, name);
    process.stdout.write(`\n→ ${name} (forceMode=${mode})\n`);
    for (let i = 0; i < COUNT; i++) {
      const t = i / FPS;
      const intro = Math.min(2, 1.5 * t);
      const url = await page.evaluate((t, intro, q, mode) => window.__bake.frame(t, intro, q, mode), t, intro, Q, mode);
      const buf = Buffer.from(url.split(',')[1], 'base64');
      fs.writeFileSync(path.join(dir, `f_${String(i).padStart(3, '0')}.webp`), buf);
      total += buf.length;
      if ((i + 1) % 30 === 0 || i === COUNT - 1) {
        process.stdout.write(`\r  ${i + 1}/${COUNT} · ${(total / 1e6).toFixed(1)} MB · ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      }
    }
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({
      mode: name, forceMode: mode, fps: FPS, count: COUNT, duration: DUR, w: 1064, h: 766,
    }, null, 2));
    console.log(`\n✓ ${path.relative(ROOT, dir)} · ${(total / 1e6).toFixed(1)} MB`);
  }
}, { viewport: { width: 1400, height: 900 } }));

console.log(`\ndone · ${((Date.now() - t0) / 1000).toFixed(0)}s`);
