// 临时：测 Canvas 2D 软光栅能跑多快（决定用不用逐三角填充）
import { withServer, withPage } from './lib/common.mjs';
await withServer(base => withPage(base + '/projects/23-phantom-mask-歌剧魅影/', async page => {
  const r = await page.evaluate(() => {
    const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1244;
    const c = cv.getContext('2d');
    // 3000 个小三角，铺满画面
    let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const tris = [];
    for (let i = 0; i < 3000; i++) {
      const x = rnd() * 1080, y = rnd() * 1244, s = 12 + rnd() * 20;
      tris.push([x, y, x + (rnd() - 0.5) * s, y + (rnd() - 0.5) * s, x + (rnd() - 0.5) * s, y + (rnd() - 0.5) * s,
                 Math.floor(rnd() * 5)]);
    }
    const fillEach = () => {
      c.clearRect(0, 0, 1080, 1244);
      for (const t of tris) {
        c.beginPath(); c.moveTo(t[0], t[1]); c.lineTo(t[2], t[3]); c.lineTo(t[4], t[5]); c.closePath();
        c.fillStyle = ['#fff', '#f8f4e8', '#efe8d4', '#e2d8bc', '#d0c3a0'][t[6]];
        c.fill();
      }
    };
    const fillBatched = () => {
      c.clearRect(0, 0, 1080, 1244);
      const b = [new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D()];
      for (const t of tris) {
        const p = b[t[6]];
        p.moveTo(t[0], t[1]); p.lineTo(t[2], t[3]); p.lineTo(t[4], t[5]); p.closePath();
      }
      for (let i = 0; i < 5; i++) { c.fillStyle = ['#fff', '#f8f4e8', '#efe8d4', '#e2d8bc', '#d0c3a0'][i]; c.fill(b[i]); }
    };
    const time = fn => { fn(); const s = performance.now(); for (let i = 0; i < 10; i++) fn(); return (performance.now() - s) / 10; };
    return { each: time(fillEach), batched: time(fillBatched) };
  });
  console.log('3000 tris · per-triangle fill:', r.each.toFixed(2), 'ms');
  console.log('3000 tris · batched into 5 Path2D:', r.batched.toFixed(2), 'ms');
}, { viewport: { width: 1200, height: 1500 } }));
