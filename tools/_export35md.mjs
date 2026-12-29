// 35 · 分子动力学 · 方案 B（平涂原子云 + 分子上 HUD）导出 MP4
// 主体大小对齐乐高版（assets/lego/f_285.webp = lego-stills/still_9.5 同一时刻同一参数）：
//   量乐高帧 alpha 包围盒宽度 → 原子云整段循环的中位宽度缩放到同宽，水平垂直居中
// 用法：node tools/_export35md.mjs [--gain 1] [--water 0] [--hud groove,peptide,hot,chains]
//   → exports/35-protein-hero-蛋白丝带/蛋白丝带-分子动力学-1064x766-10s-vN.mp4（自动编号不覆盖）
import fs from 'node:fs';
import os from 'node:os';
import nodePath from 'node:path';
const TMP = nodePath.join(os.tmpdir(), 'md35'); fs.mkdirSync(TMP, { recursive: true });
import path from 'node:path';
import { withServer, withPage, ROOT, args } from './lib/common.mjs';

const a = args();
const NAME = '35-protein-hero-蛋白丝带';
const OUT = path.join(ROOT, 'exports', NAME);
fs.mkdirSync(OUT, { recursive: true });
let v = 1; while (fs.existsSync(path.join(OUT, `蛋白丝带-分子动力学-1064x766-10s-v${v}.mp4`))) v++;
const out = path.join(OUT, `蛋白丝带-分子动力学-1064x766-10s-v${v}.mp4`);
const hudKeys = (a.hud ?? 'groove,peptide,hot,chains').split(',').filter(Boolean);
const opts = {
  modeGain: Number(a.gain ?? 1), water: a.water !== '0', spin: false,
  hud: hudKeys.length ? Object.fromEntries(['groove', 'peptide', 'hot', 'chains'].map(k => [k, hudKeys.includes(k)])) : null,
};

await withServer(base => withPage(`${base}/projects/${encodeURIComponent(NAME)}/md-preview.html?t=0`, async page => {
  await page.waitForFunction('window.__ready === true', { timeout: 180000 });
  const res = await page.evaluate(async (opts) => {
    const { createMDHero } = await import('./md-hero.js');
    const hero = await createMDHero();
    const W = 1064, H = 766;
    const bboxOf = (ctx, test) => {
      const d = ctx.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (test(d, i)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
    };
    // 乐高参考帧
    const img = new Image(); img.src = './assets/lego/f_285.webp'; await img.decode();
    const lc = document.createElement('canvas'); lc.width = W; lc.height = H;
    const lx = lc.getContext('2d', { willReadFrequently: true }); lx.drawImage(img, 0, 0);
    const c0 = lx.getImageData(2, 2, 1, 1).data;   // 乐高帧是不透明底：按角落底色差分
    const lego = bboxOf(lx, (d, i) => Math.abs(d[i] - c0[0]) + Math.abs(d[i + 1] - c0[1]) + Math.abs(d[i + 2] - c0[2]) > 30);
    lego.bg = [...c0.slice(0, 3)];
    // 原子云：整段循环 20 个采样（无水、无 HUD）
    const mc = document.createElement('canvas'); mc.width = W; mc.height = H;
    const mx = mc.getContext('2d', { willReadFrequently: true });
    const boxes = [];
    for (let s = 0; s < 20; s++) {
      hero.render(mx, s * 0.5, { ...opts, water: false, hud: null });
      boxes.push(bboxOf(mx, (d, i) => Math.abs(d[i] - 16) + Math.abs(d[i + 1] - 18) + Math.abs(d[i + 2] - 29) > 30));
    }
    const med = k => boxes.map(b => b[k]).sort((p, q) => p - q)[boxes.length >> 1];
    const mdW = med('w'), mdH = med('h'), mdCx = med('cx'), mdCy = med('cy');
    const k = lego.w / mdW;
    const fit = { k, ox: W / 2 - mdCx * k, oy: H / 2 - mdCy * k };
    // 校验：缩放后再量一次 t=9.5
    hero.render(mx, 9.5, { ...opts, water: false, hud: null, fit });
    const after = bboxOf(mx, (d, i) => Math.abs(d[i] - 16) + Math.abs(d[i + 1] - 18) + Math.abs(d[i + 2] - 29) > 30);
    hero.render(mx, 9.5, { ...opts, fit });
    const still = mc.toDataURL('image/png');

    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const { exportMP4 } = await import('/core/export.js');
    const { bytes, codec } = await exportMP4(t => hero.render(ctx, t, { ...opts, fit }), canvas, { duration: 10, fps: 30 });
    let bin = ''; const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return { b64: btoa(bin), codec, lego, md: { w: mdW, h: mdH }, k, after, still };
  }, opts);
  fs.writeFileSync(out, Buffer.from(res.b64, 'base64'));
  fs.writeFileSync(nodePath.join(TMP, 'md-export-still.png'), Buffer.from(res.still.split(',')[1], 'base64'));
  console.log(`乐高底色 ${res.lego.bg} · 乐高主体 ${res.lego.w}×${res.lego.h}（x ${res.lego.x0}–${res.lego.x1}, y ${res.lego.y0}–${res.lego.y1}）`);
  console.log(`原子云中位 ${res.md.w}×${res.md.h} → 缩放 ×${res.k.toFixed(3)} → t=9.5 实测 ${res.after.w}×${res.after.h}（x ${res.after.x0}–${res.after.x1}, y ${res.after.y0}–${res.after.y1}）`);
  console.log(`✓ ${path.relative(ROOT, out)} · ${(fs.statSync(out).size / 1e6).toFixed(1)} MB · ${res.codec}`);
}, { viewport: { width: 1200, height: 900 } }));
