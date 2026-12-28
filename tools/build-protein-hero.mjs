// 离线烘焙 proteinbase hero 的蛋白动画帧序列 → projects/35-protein-hero-蛋白丝带/assets/frames/
//
// 帧内容 = 原页面 three.js 场景的实时渲染（bake.html / bake.js）：残基描出（intro，前 1.33 s）+
// 丝带旋转 + ASCII 字符场 / 实体分界线摆动。运行时 Canvas 2D 只按帧号 drawImage。
// 每帧裁成 1064×766（= hero 画幅），WebP（带 alpha），文件名 f_000.webp …，另写 meta.json。
//
// 用法：node tools/build-protein-hero.mjs [--fps 30] [--dur 10] [--q 0.82]
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT, args } from './lib/common.mjs';

const a = args();
const FPS = Number(a.fps || 30);
const DUR = Number(a.dur || 10);
const Q = Number(a.q || 0.82);
const NAME = '35-protein-hero-蛋白丝带';
const OUT = path.join(ROOT, 'projects', NAME, 'assets', 'frames');
const COUNT = Math.round(FPS * DUR);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

let total = 0;
const t0 = Date.now();
await withServer(base => withPage(`${base}/projects/${encodeURIComponent(NAME)}/bake.html?w=635&h=400&pr=2`, async page => {
  await page.waitForFunction('window.__ready === true || window.__error', { timeout: 60000 });
  const err = await page.evaluate(() => window.__error || null);
  if (err) throw new Error(err);
  for (let i = 0; i < COUNT; i++) {
    const t = i / FPS;
    const intro = Math.min(2, 1.5 * t);   // 原页面：z 从 0 以 1.5/s 增到 2
    const url = await page.evaluate((t, intro, q) => window.__bake.frame(t, intro, q), t, intro, Q);
    const buf = Buffer.from(url.split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT, `f_${String(i).padStart(3, '0')}.webp`), buf);
    total += buf.length;
    if ((i + 1) % 30 === 0 || i === COUNT - 1) process.stdout.write(`\r  ${i + 1}/${COUNT} · ${(total / 1e6).toFixed(1)} MB · ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
}, { viewport: { width: 1400, height: 900 } }));

fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify({ fps: FPS, count: COUNT, duration: DUR, w: 1064, h: 766 }, null, 2));
console.log(`\n✓ ${path.relative(ROOT, OUT)} · ${COUNT} 帧 · ${FPS} fps · ${DUR} s · ${(total / 1e6).toFixed(1)} MB`);
