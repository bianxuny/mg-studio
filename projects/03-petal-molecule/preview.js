import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { rng, TAU, gauss } from '../../core/math.js';
import { layoutGarden, drawFlower, GARDEN } from './garden.js';
import { drawPetal, petalTones, PETAL_BLUES } from './petal.js';
import { loadMolecule } from './molecule.js';
import MOL from './assets/molecule.json';

const flowers = layoutGarden();
const mol = loadMolecule({ count: 720 });
const MOL_SCALE = 2.0;   // 每 SVG 单位 = 2.0 设计单位
console.log('[preview] flowers', flowers.length, 'petal targets', mol.targets.length, 'labels', mol.labels.length);

function stage(canvas) {
  const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });
  return { ctx, W, H, iso, u };
}
function garden(ctx, iso, u, opts) {
  const inner = flowers.filter(f => f.band < 0), ring = flowers.filter(f => f.band >= 0);
  for (const f of ring) drawFlower(ctx, f, iso, u, { ...opts, green: opts.green * GARDEN.outerAlpha[f.band], head: opts.head * GARDEN.outerAlpha[f.band] });
  for (const f of inner) drawFlower(ctx, f, iso, u, opts);
}
// 分子在屏幕上的变换：中心放在花园上空
const molXY = (W, H, u, cx = 0.5, cy = 0.38) => (x, y) => [W * cx + (x - mol.center[0]) * MOL_SCALE * u, H * cy + (y - mol.center[1]) * MOL_SCALE * u];
function molecule(ctx, toS, u, k = 1) {
  const r = rng(9);
  const ordered = mol.targets.map(t => ({ t, z: r() })).sort((a, b) => a.z - b.z);   // 随机叠放 = 鱼鳞感
  for (const { t } of ordered) {
    const [x, y] = toS(t.x, t.y);
    const tones = t.color ? petalTones(t.color) : PETAL_BLUES[Math.floor(r() * PETAL_BLUES.length)];
    drawPetal(ctx, x, y, 2.9 * u * k, t.angle, 0.75 + 0.25 * r(), tones, 1);
  }
  ctx.save();
  const [ox, oy] = toS(0, 0), [x1] = toS(1, 0);
  ctx.setTransform((x1 - ox), 0, 0, (x1 - ox), ox, oy);
  for (const l of mol.labels) { ctx.fillStyle = l.fill; ctx.fill(l.path); }
  ctx.restore();
}

// 起点
{ const { ctx, iso, u } = stage(document.getElementById('start')); garden(ctx, iso, u, { head: 1, green: 1 }); }
// 过程示意：茎叶半退、花瓣散在天空
{
  const { ctx, W, H, iso, u } = stage(document.getElementById('mid'));
  garden(ctx, iso, u, { head: 0, green: 0.45 });
  const r = rng(21);
  for (let i = 0; i < 700; i++) {
    const a = r() * TAU, rad = Math.pow(r(), 0.6);
    const x = W * 0.5 + Math.cos(a) * rad * W * 0.48 + gauss(r) * 20, y = H * 0.42 + Math.sin(a) * rad * H * 0.3 - r() * H * 0.1;
    drawPetal(ctx, x, y, 2.3 * u * (0.8 + r() * 0.5), r() * TAU, Math.cos(r() * TAU), PETAL_BLUES[i % 4], 0.85);
  }
}
// 终点
{ const { ctx, W, H, iso, u } = stage(document.getElementById('end')); molecule(ctx, molXY(W, H, u), u); }
// 分子局部放大（NO₂ 与环相接处）
{
  const c = document.getElementById('zoom'), ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  const u = 1244 / 190 * 3.2, toS = (x, y) => [c.width * 0.5 + (x - 56) * MOL_SCALE * u, c.height * 0.5 + (y - 42) * MOL_SCALE * u];
  molecule(ctx, toS, u);
}
// 单片花瓣：正面 / 侧翻 / 背面 × 几种配色
{
  const c = document.getElementById('petals'), ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  const rows = [PETAL_BLUES[0], PETAL_BLUES[3], petalTones('#009D9A'), petalTones('#8A3FFC'), petalTones('#DA1E28')];
  rows.forEach((tn, i) => [1, 0.35, -1].forEach((f, j) => drawPetal(ctx, 260 + j * 280, 130 + i * 205, 150, 0.25, f, tn, 1)));
}
// 原稿
{
  const c = document.getElementById('orig'), ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  const s = c.height / MOL.viewBox[3]; ctx.setTransform(s, 0, 0, s, (c.width - MOL.viewBox[2] * s) / 2, 0);
  for (const [d, fill] of MOL.paths) { ctx.fillStyle = fill; ctx.fill(new Path2D(d)); }
}
window.previewReady = true;
