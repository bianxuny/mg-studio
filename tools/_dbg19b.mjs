// 量一下张合的幅度：逐帧算非白像素的横向包围盒
import { withServer, withPage } from './lib/common.mjs';
const proj = encodeURI('projects/19-bone-bloom-骨骼开花/');
await withServer(base => withPage(base + '/' + proj + '?t=0', async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 60000 });
  const rows = await page.evaluate(() => {
    const cv = document.querySelector('#mg-stage canvas'), ctx = cv.getContext('2d');
    const out = [];
    for (let t = 1.95; t <= 5.0; t += 0.25) {
      window.renderAt(t);
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      let x0 = 1e9, x1 = -1e9;
      for (let y = Math.floor(cv.height * 0.28); y < cv.height * 0.72; y++) {
        for (let x = 0; x < cv.width; x++) {
          const i = (y * cv.width + x) * 4;
          if (d[i] < 160 && d[i + 1] < 170 && d[i + 2] < 180) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
        }
      }
      out.push([t.toFixed(2), x0, x1, x1 - x0]);
    }
    return out;
  });
  for (const r of rows) console.log(r.join('\t'));
}, { viewport: { width: 1200, height: 1500 } }));
