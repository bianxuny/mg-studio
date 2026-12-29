// 把 35 的乐高积木版（assets/lego/ 帧序列，10 s @ 30 fps，1064×766）导出为 MP4
// 用法：node tools/_export35lego.mjs   → exports/35-protein-hero-蛋白丝带/蛋白丝带-乐高-1064x766-10s-vN.mp4（自动编号不覆盖）
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const NAME = '35-protein-hero-蛋白丝带';
const OUT = path.join(ROOT, 'exports', NAME);
fs.mkdirSync(OUT, { recursive: true });
let v = 1; while (fs.existsSync(path.join(OUT, `蛋白丝带-乐高-1064x766-10s-v${v}.mp4`))) v++;
const out = path.join(OUT, `蛋白丝带-乐高-1064x766-10s-v${v}.mp4`);

await withServer(base => withPage(`${base}/projects/${encodeURIComponent(NAME)}/lego-preview.html`, async page => {
  const { b64, codec } = await page.evaluate(async () => {
    const meta = await fetch('./assets/lego/meta.json').then(r => r.json());
    const frames = await Promise.all(Array.from({ length: meta.count }, (_, i) => {
      const img = new Image(); img.src = `./assets/lego/f_${String(i).padStart(3, '0')}.webp`;
      return img.decode().then(() => img);
    }));
    const canvas = document.createElement('canvas'); canvas.width = 1064; canvas.height = 766;
    const ctx = canvas.getContext('2d');
    const renderAt = t => { ctx.fillStyle = '#10121d'; ctx.fillRect(0, 0, 1064, 766); ctx.drawImage(frames[Math.min(meta.count - 1, Math.max(0, Math.floor(t * meta.fps + 1e-6)))], 0, 0); };
    const { exportMP4 } = await import('/core/export.js');
    const { bytes, codec } = await exportMP4(renderAt, canvas, { duration: meta.duration, fps: 30 });
    let bin = ''; const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return { b64: btoa(bin), codec };
  });
  fs.writeFileSync(out, Buffer.from(b64, 'base64'));
  console.log(`✓ ${path.relative(ROOT, out)} · ${(fs.statSync(out).size / 1e6).toFixed(1)} MB · ${codec}`);
}, { viewport: { width: 1200, height: 900 } }));
