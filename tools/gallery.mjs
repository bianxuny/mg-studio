// 生成效果图库：每个项目取 3 个时刻渲染，拼成一条 3 帧效果条 → docs/gallery/<slug>.jpg
// 用法：pnpm gallery
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const PROJ = path.join(ROOT, 'projects');
const OUT = path.join(ROOT, 'docs', 'gallery');
fs.mkdirSync(OUT, { recursive: true });

const names = fs.readdirSync(PROJ)
  .filter(n => fs.existsSync(path.join(PROJ, n, 'index.html')))
  .filter(n => n !== '_archive' && n !== '_template')
  .sort();

const slugOf = n => n.split('-').slice(0, 2).join('-');

// 在页面里把 3 张截图拼成一条效果条
const composeStrip = async (page, selector) => page.evaluate(async (sel) => {
  const c = document.querySelector(sel) || document.querySelector('canvas');
  const m = window.mgMeta || { title: document.title, duration: 8, format: 'card' };
  const dur = m.duration || 8;
  const ts = [dur * 0.25, dur * 0.52, dur * 0.80];
  const shots = [];
  for (const t of ts) {
    window.renderAt(Math.min(t, dur - 1e-3));
    shots.push(c.toDataURL('image/jpeg', 0.86));
  }
  const imgs = await Promise.all(shots.map(s => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = s; })));
  const MAXW = 390, MAXH = 430, GAP = 10, PAD = 12;
  const cells = imgs.map(i => {
    const k = Math.min(MAXW / i.width, MAXH / i.height);
    return { w: Math.round(i.width * k), h: Math.round(i.height * k) };
  });
  const W = cells.reduce((a, b) => a + b.w, 0) + GAP * (cells.length - 1) + PAD * 2;
  const H = Math.max(...cells.map(c => c.h)) + PAD * 2;
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const x = out.getContext('2d');
  x.fillStyle = '#E8EAED'; x.fillRect(0, 0, W, H);
  let ox = PAD;
  imgs.forEach((im, i) => {
    x.drawImage(im, ox, PAD + (H - PAD * 2 - cells[i].h) / 2, cells[i].w, cells[i].h);
    ox += cells[i].w + GAP;
  });
  return { jpg: out.toDataURL('image/jpeg', 0.84), title: m.title, duration: dur, format: m.format, W: m.W, H: m.H };
}, selector);

const meta = [];
await withServer(async base => {
  for (const name of names) {
    const slug = slugOf(name);
    let r = null;
    try {
      r = await withPage(`${base}/projects/${name}/?t=0`, async page => {
        await page.waitForFunction('window.sceneReady === true', { timeout: 60000 });
        return composeStrip(page, '#mg-stage canvas');
      });
    } catch (e) {
      // 没有可播放舞台的项目：退回到静态确认页
      const preview = path.join(PROJ, name, 'watch-preview.html');
      if (fs.existsSync(preview)) {
        try {
          r = await withPage(`${base}/projects/${name}/watch-preview.html`, async page => {
            await new Promise(res => setTimeout(res, 800));
            const jpg = await page.evaluate(() => (document.querySelector('#scene') || document.querySelector('canvas')).toDataURL('image/jpeg', 0.86));
            return { jpg, title: name, duration: 0, format: 'card', W: 0, H: 0 };
          });
        } catch (e2) { r = null; }
      }
    }
    if (r) {
      fs.writeFileSync(path.join(OUT, `${slug}.jpg`), Buffer.from(r.jpg.split(',')[1], 'base64'));
      meta.push({ slug, name, title: r.title, duration: r.duration, format: r.format, W: r.W, H: r.H });
      process.stderr.write(`✓ ${slug}\n`);
    } else {
      meta.push({ slug, name, error: 'render failed' });
      process.stderr.write(`✗ ${slug}\n`);
    }
  }
});

fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(meta, null, 2));
console.log(`done: ${meta.filter(m => !m.error).length}/${names.length} → docs/gallery/`);
