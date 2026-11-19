// 视频联系表：把任意 MP4（参考视频 / 自己导出的成片）按固定间隔抽帧拼成一张图
// 用途：①分析参考视频的节奏与转场 ②验证导出的 MP4 时长、分辨率、画面是否正确
// 用法：pnpm sheet <视频路径> [--every 0.25] [--from 0] [--to 15] [--cols 8] [--width 240]
import fs from 'node:fs';
import path from 'node:path';
import { args, withServer, withPage, save, ROOT } from './lib/common.mjs';

const a = args(); const src = a._[0];
if (!src || !fs.existsSync(src)) throw new Error('用法：pnpm sheet <视频路径> [--every 0.25] [--from 0] [--to 15]');

// 视频需要在 dev server 根目录下才能被页面读取 → 临时拷到 .tmp/
const tmpDir = path.join(ROOT, '.tmp'); fs.mkdirSync(tmpDir, { recursive: true });
const tmp = path.join(tmpDir, `sheet-${Date.now()}.mp4`); fs.copyFileSync(src, tmp);
const out = path.join(ROOT, 'exports', '_sheets', `${path.basename(src).replace(/\.[^.]+$/, '')}.jpg`);

try {
  await withServer(base => withPage(`${base}/core/blank.html`, async page => {
    const r = await page.evaluate(async (url, o) => {
      const v = document.createElement('video'); v.src = url; v.muted = true; document.body.append(v);
      await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('无法解码视频')); });
      const from = o.from, to = Math.min(o.to ?? v.duration, v.duration), every = o.every;
      const tw = o.width, th = Math.round(tw * v.videoHeight / v.videoWidth), lab = 18, times = [];
      for (let t = from; t < to - 1e-6; t += every) times.push(+t.toFixed(3));
      const cols = Math.min(o.cols, times.length), rows = Math.ceil(times.length / cols);
      const c = document.createElement('canvas'); c.width = cols * tw; c.height = rows * (th + lab);
      const x = c.getContext('2d'); x.fillStyle = '#8D8D8D'; x.fillRect(0, 0, c.width, c.height);
      for (let i = 0; i < times.length; i++) {
        v.currentTime = times[i]; await new Promise(r => (v.onseeked = r));
        const px = (i % cols) * tw, py = Math.floor(i / cols) * (th + lab);
        x.drawImage(v, px, py + lab, tw, th);
        x.fillStyle = '#fff'; x.font = '12px system-ui'; x.fillText(`${times[i]}s`, px + 5, py + 13);
      }
      return { duration: v.duration, w: v.videoWidth, h: v.videoHeight, n: times.length, img: c.toDataURL('image/jpeg', 0.85) };
    }, `/.tmp/${path.basename(tmp)}`, { every: Number(a.every || 0.5), from: Number(a.from || 0), to: a.to ? Number(a.to) : undefined, cols: Number(a.cols || 8), width: Number(a.width || 240) });
    await save(out, r.img);
    console.log(`✓ ${path.relative(ROOT, out)}\n  视频 ${r.w}×${r.h} · ${r.duration.toFixed(2)}s · 抽 ${r.n} 帧`);
  }));
} finally { fs.rmSync(tmp, { force: true }); }
