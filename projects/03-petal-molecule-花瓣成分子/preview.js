import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { rng, TAU, gauss } from '../../core/math.js';
import { layoutGarden, drawFlower, GARDEN } from '../../core/elements/garden.js';
import { drawPetal, petalTones, PETAL_BLUES } from '../../core/elements/petal.js';
import { loadMolecule } from './molecule.js';
import MOL from './assets/molecule.json';

const flowers = layoutGarden();
const mol = loadMolecule({ count: 2400 });
const MOL_WIDTH = 0.68;     // 分子宽度 = 茎叶区宽度 × 0.68
const MOL_OVERLAP = 10;     // 分子底部压进后排茎叶的深度（设计单位）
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
  // 外圈半透明：茎叶、花头、残留花苞一起降透明度
  for (const f of ring) drawFlower(ctx, f, iso, u, { ...opts, green: opts.green * GARDEN.outerAlpha[f.band], head: opts.head * GARDEN.outerAlpha[f.band] });
  for (const f of inner) drawFlower(ctx, f, iso, u, opts);
}
// 分子定位：宽度 = 茎叶区宽度 × MOL_WIDTH，居中；底部压进后排茎叶（交叠）
function molPlacement(iso, u) {
  const L = GARDEN.inner, [xl] = iso(-L, 0, L), [xr] = iso(L, 0, -L), [, yTop] = iso(-L, 0, -L);
  const stemTop = yTop - 12 * u, [x0, y0, x1, y1] = mol.bbox;
  const s = ((xr - xl) * MOL_WIDTH) / (x1 - x0), left = (xl + xr) / 2 - ((x1 - x0) * s) / 2;
  const bottom = stemTop + MOL_OVERLAP * u;
  return { s, toS: (x, y) => [left + (x - x0) * s, bottom - (y1 - y) * s] };
}
function molecule(ctx, { s, toS }, t = 0) {
  for (const p of mol.targets) {
    const bob = Math.sin(t * 1.1 + p.ph) * 0.25 * s;   // 浮动
    const [x, y] = toS(p.x, p.y);
    const tones = p.color ? petalTones(p.color) : PETAL_BLUES[Math.floor(p.z * PETAL_BLUES.length)];
    drawPetal(ctx, x, y + bob, 0.75 * s * p.size, p.angle, p.flip, tones, p.alpha);
  }
}

// 起点：满园
{ const { ctx, iso, u } = stage(document.getElementById('start')); garden(ctx, iso, u, { head: 1, green: 1 }); }
// 过程示意：花头被吹走，茎叶保留；小花瓣在空中离散回旋
{
  const { ctx, W, H, iso, u } = stage(document.getElementById('mid'));
  garden(ctx, iso, u, { head: 0, bud: 1, green: 1 });
  const r = rng(21);
  for (let i = 0; i < 1800; i++) {
    const a = r() * TAU, rad = Math.pow(r(), 0.7);
    const x = W * 0.5 + Math.cos(a) * rad * W * 0.46 + gauss(r) * 14, y = H * 0.36 + Math.sin(a) * rad * H * 0.2 + gauss(r) * 10;
    drawPetal(ctx, x, y, 1.25 * u * (0.6 + r() * 0.6), r() * TAU, Math.cos(r() * TAU), PETAL_BLUES[i % 4], 0.2 + r() * 0.75);
  }
}
// 终点：茎叶保留，分子悬在茎叶上方、与茎叶同宽
{ const { ctx, iso, u } = stage(document.getElementById('end')); garden(ctx, iso, u, { head: 0, bud: 1, green: 1 }); molecule(ctx, molPlacement(iso, u)); }
// 分子局部放大
{
  const c = document.getElementById('zoom'), ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  const s = 34, toS = (x, y) => [c.width * 0.5 + (x - 52) * s, c.height * 0.5 + (y - 44) * s];
  molecule(ctx, { s, toS });
}
// 残留花苞：同一朵花，花瓣吹走前 / 后（放大）
{
  const c = document.getElementById('bud'), ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  const at = (cx, cy) => () => [cx, cy, 0], U = 1244 / 190 * 4.6;
  const f = flowers.find(f => f.band < 0 && f.o === 1 && Math.abs(f.bend) < 0.3);
  drawFlower(ctx, f, at(330, 900), U, { head: 1, green: 1 });
  drawFlower(ctx, f, at(750, 900), U, { head: 0, bud: 1, green: 1 });
  ctx.fillStyle = '#697077'; ctx.font = '30px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('吹走前', 330, 980); ctx.fillText('吹走后（留花苞）', 750, 980);
}
// 原稿
{
  const c = document.getElementById('orig'), ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  const sc = c.height / MOL.viewBox[3]; ctx.setTransform(sc, 0, 0, sc, (c.width - MOL.viewBox[2] * sc) / 2, 0);
  for (const [d, fill] of MOL.paths) { ctx.fillStyle = fill; ctx.fill(new Path2D(d)); }
}
window.previewReady = true;
