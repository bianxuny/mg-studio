// 把 35 的 ideas.html 四张静帧各存一张 PNG（评审用）
// 用法：node tools/_ideas35.mjs
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const NAME = '35-protein-hero-蛋白丝带';
const OUT = path.join(ROOT, 'projects', NAME, 'assets', 'ideas');
fs.mkdirSync(OUT, { recursive: true });

await withServer(base => withPage(`${base}/projects/${encodeURIComponent(NAME)}/ideas.html`, async page => {
  await page.waitForFunction('window.__ready === true', { timeout: 120000 });
  for (const id of ['fold', 'halftone', 'crystal', 'contour']) {
    const url = await page.evaluate((id) => {
      const c = document.getElementById(id);
      // 重新算一次，拿到干净的整幅（页面上的 canvas 已画好，直接取即可）
      return c.toDataURL('image/png');
    }, id);
    const buf = Buffer.from(url.split(',')[1], 'base64');
    const f = path.join(OUT, `${id}.png`);
    fs.writeFileSync(f, buf);
    console.log('✓', path.relative(ROOT, f), `${(buf.length / 1024).toFixed(0)} KB`);
  }
}, { viewport: { width: 1400, height: 1200 } }));

// 顺便生成一张对照总览图
