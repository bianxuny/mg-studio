// 35 乐高积木版：出关键帧（--stills）或整段帧序列（默认 10 s @ 30 fps → assets/lego/）
// 用法：node tools/_lego35.mjs [--q "n=34&order=chain"] [--stills] [--fps 30] [--dur 10]
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT, args } from './lib/common.mjs';

const a = args();
const NAME = '35-protein-hero-蛋白丝带';
const OUT = path.join(ROOT, 'projects', NAME, 'assets', a.out || 'lego');
const FPS = Number(a.fps || 30), DUR = Number(a.dur || 10);
const qs = 'w=635&h=400&pr=2' + (a.q ? '&' + a.q : '');
fs.mkdirSync(OUT, { recursive: true });

await withServer(base => withPage(`${base}/projects/${encodeURIComponent(NAME)}/lego.html?${qs}`, async page => {
  await page.waitForFunction('window.__ready === true || window.__error', { timeout: 180000 });
  const err = await page.evaluate(() => window.__error || null);
  if (err) throw new Error(err);
  console.log('info:', JSON.stringify(await page.evaluate(() => window.__info)));
  const times = a.stills ? [1.5, 3, 4.5, 6.6, 8, 9.5] : Array.from({ length: Math.round(FPS * DUR) }, (_, i) => i / FPS);
  for (let i = 0; i < times.length; i++) {
    const url = await page.evaluate(t => window.__lego.frame(t), times[i]);
    const name = a.stills ? `still_${times[i].toFixed(1)}.webp` : `f_${String(i).padStart(3, '0')}.webp`;
    fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64'));
    if (!a.stills && ((i + 1) % 30 === 0)) process.stdout.write(`\r  ${i + 1}/${times.length}`);
  }
  if (!a.stills) fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify({ fps: FPS, count: times.length, duration: DUR, w: 1064, h: 766 }, null, 2));
  console.log('\n✓', path.relative(ROOT, OUT));
}, { viewport: { width: 1400, height: 900 } }));
