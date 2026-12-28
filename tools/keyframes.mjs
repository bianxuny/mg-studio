// 关键帧总览：在指定时刻逐帧渲染，拼成一张带时间标注的联系表（评审节奏用）
// 用法：pnpm frames --project 01-digital-sea 0.5 3 6 9 12 14.5 [--cols 6] [--format card] [--v vine]
//       不给时刻 → 自动按 ACTS 每幕取 2 帧
import path from 'node:path';
import { args, projectDir, withServer, withPage, save, ROOT } from './lib/common.mjs';

const a = args(); const name = a.project; projectDir(name);
const times = a._.map(Number);
const out = path.join(ROOT, 'exports', name, 'frames', `keyframes${a.v ? '-' + a.v : ''}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '')}.jpg`);

const vq = a.v ? `&v=${a.v}` : '';
await withServer(base => withPage(`${base}/projects/${name}/?t=0${a.format ? `&format=${a.format}` : ''}${vq}`, async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 60000 });
  const sheet = await page.evaluate(async (times, cols) => {
    const { acts, duration } = window.mgMeta;
    if (!times.length) {
      const st = Object.values(acts).sort((x, y) => x - y);
      for (let i = 0; i < st.length - 1; i++) times.push(+(st[i] + (st[i + 1] - st[i]) * 0.3).toFixed(2), +(st[i] + (st[i + 1] - st[i]) * 0.8).toFixed(2));
    }
    const src = document.querySelector('#mg-stage canvas'), tw = 300, th = Math.round(tw * src.height / src.width), lab = 22;
    cols = Math.min(cols, times.length);
    const rows = Math.ceil(times.length / cols), c = document.createElement('canvas');
    c.width = cols * tw; c.height = rows * (th + lab);
    const x = c.getContext('2d'); x.fillStyle = '#8D8D8D'; x.fillRect(0, 0, c.width, c.height);
    times.forEach((t, i) => {
      window.renderAt(Math.min(t, duration - 1e-3));
      const px = (i % cols) * tw, py = Math.floor(i / cols) * (th + lab);
      x.drawImage(src, px, py + lab, tw, th);
      const act = Object.entries(acts).filter(([, v]) => v <= t).sort((p, q) => q[1] - p[1])[0]?.[0] ?? '';
      x.fillStyle = '#fff'; x.font = '13px system-ui'; x.fillText(`${t}s · ${act}`, px + 6, py + 15);
    });
    return c.toDataURL('image/jpeg', 0.88);
  }, times, Number(a.cols || 6));
  await save(out, sheet);
  console.log(`✓ ${path.relative(ROOT, out)}`);
}));
