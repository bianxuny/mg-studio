// 35 · 分子动力学方向：三方案静帧 → PNG
// 用法：python3 tools/_md35_prep.py && node tools/_md35.mjs [view=yaw,pitch,roll,flip]
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const NAME = '35-protein-hero-蛋白丝带';
const OUT = path.join(ROOT, 'projects', NAME, 'assets', 'ideas');
const view = process.argv.find(a => a.startsWith('view='));
const qs = view ? `?view=${view.slice(5)}` : '';

await withServer(base => withPage(`${base}/projects/${encodeURIComponent(NAME)}/md.html${qs}`, async page => {
  await page.waitForFunction('window.__ready === true', { timeout: 600000, polling: 1000 });
  const shots = await page.evaluate(() => {
    const o = {};
    for (const [k, c] of Object.entries(window.__md)) o[k] = c.toDataURL('image/png');
    // 总览：每行 = 方案主图 + 下方 4 格运动小图
    const W = 1064, H = 766, PAD = 28, LAB = 44;
    const strip = window.__md.Astrip;
    const rowH = LAB + H + 10 + strip.height * (W / strip.width);
    const c = document.createElement('canvas'); c.width = W + PAD * 2; c.height = PAD + 3 * (rowH + PAD);
    const x = c.getContext('2d');
    x.fillStyle = '#0b0c14'; x.fillRect(0, 0, c.width, c.height);
    const names = { A: 'A · 会呼吸的凹槽（表面 + 肽段光源，需光照破例）', B: 'B · 平涂原子云（Canvas 2D，守系列约束）', C: 'C · 活跃度热图（字符场，颜色 = B 因子）' };
    ['A', 'B', 'C'].forEach((id, r) => {
      const y = PAD + r * (rowH + PAD);
      x.fillStyle = '#fff'; x.font = '600 22px -apple-system, "PingFang SC", sans-serif'; x.fillText(names[id], PAD, y + 28);
      x.drawImage(window.__md[id], PAD, y + LAB);
      const s = window.__md[id + 'strip'];
      x.drawImage(s, PAD, y + LAB + H + 10, W, s.height * (W / s.width));
    });
    o.overview = c.toDataURL('image/png');
    return o;
  });
  const files = { A: 'md-A.png', B: 'md-B.png', C: 'md-C.png', Astrip: 'md-A-motion.png', Bstrip: 'md-B-motion.png', Cstrip: 'md-C-motion.png', overview: 'md-overview.png' };
  for (const [k, f] of Object.entries(files)) {
    const buf = Buffer.from(shots[k].split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT, f), buf);
    console.log('✓', f, `${(buf.length / 1024).toFixed(0)} KB`);
  }
}, { viewport: { width: 1200, height: 900 } }));
