import { drawTulip, tulipShapes, TULIP_COLORS } from '../../core/elements/tulip.js';
import PILL from '../../core/assets/pill.json';

// ① 三种形态（放大）
[0, 0.5, 1].forEach((o, i) => {
  const c = document.getElementById(`v${i}`), ctx = c.getContext('2d');
  const k = 24;
  drawTulip(ctx, o, c.width / 2 - 0.6 * k + 40, c.height - 70, k, { bend: 0.6 });
  // 地面线
  ctx.strokeStyle = '#DDE1E6'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(120, c.height - 70); ctx.lineTo(c.width - 120, c.height - 70); ctx.stroke();
});
const sw = document.getElementById('sw');
for (const [k, v] of Object.entries(TULIP_COLORS)) {
  if (['leaf2L', 'leaf2D', 'leafL'].includes(k)) continue;
  sw.insertAdjacentHTML('beforeend', `<div><em style="background:${v}"></em>${v}</div>`);
}

// ② 实际尺寸：与 epic 场景同一套等距投影
const cv = document.getElementById('scene'), ctx = cv.getContext('2d');
const W = cv.width, H = cv.height, u = H / 190;
const C30 = Math.cos(Math.PI / 6), S30 = Math.sin(Math.PI / 6), OX = W / 2, OY = H * 0.7;
const iso = (X, Y, Z) => [OX + (X - Z) * C30 * u, OY + ((X + Z) * S30 - Y) * u];
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
ctx.lineWidth = Math.max(0.5, 0.2 * u);
const N = 77;
for (let i = -N; i <= N; i += 7) for (const [a, b] of [[[i, -N], [i, N]], [[-N, i], [N, i]]]) {
  const [x0, y0] = iso(a[0], 0, a[1]), [x1, y1] = iso(b[0], 0, b[1]), g = ctx.createLinearGradient(x0, y0, x1, y1), e = 1 - Math.abs(i) / N;
  g.addColorStop(0, 'rgba(201,201,201,0)'); g.addColorStop(0.5, `rgba(201,201,201,${0.95 * e})`); g.addColorStop(1, 'rgba(201,201,201,0)');
  ctx.strokeStyle = g; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
}

// 胶囊（尺寸参考，半透明）
const img = async s => { const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); await i.decode(); return i; };
const [L, R] = await Promise.all([img(PILL.left), img(PILL.right)]);
{
  const [x, y] = iso(0, 36, 0), [cx, cy] = PILL.center, [vx, vy, vw, vh] = PILL.view;
  ctx.save(); ctx.globalAlpha = 0.3; ctx.translate(x, y); ctx.scale(0.95 * u, 0.95 * u); ctx.translate(-cx, -cy);
  ctx.drawImage(L, vx, vy, vw, vh); ctx.drawImage(R, vx, vy, vw, vh); ctx.restore();
}

// 簇状分布
const r = rng(7), flowers = [];
const clusters = [[-50, -6, 3], [-30, 20, 4], [-12, -22, 2], [6, 6, 3], [26, -16, 3], [44, 18, 4], [58, -4, 2], [-40, -32, 2]];
const pickO = () => { const v = r(); return v < 0.25 ? 0 : v < 0.6 ? 0.5 : 1; };
for (const [cx, cz, n] of clusters) for (let i = 0; i < n; i++) {
  const a = r() * Math.PI * 2, d = 2 + r() * 5;
  flowers.push({ X: cx + Math.cos(a) * d, Z: cz + Math.sin(a) * d, o: pickO(), s: 0.7 + r() * 0.3, bend: (r() - 0.5) * 1.6, stem: 0.85 + r() * 0.3 });
}
flowers.sort((a, b) => (a.X + a.Z) - (b.X + b.Z));
const K = 0.42 * u;   // 每局部单位像素：整朵高约 13 设计单位
for (const f of flowers) { const [x, y] = iso(f.X, 0, f.Z); drawTulip(ctx, f.o, x, y, K * f.s, { bend: f.bend, stem: f.stem }); }
window.previewReady = true;
console.log('flowers', flowers.length, 'height px', (tulipShapes(1).height * K).toFixed(0));
