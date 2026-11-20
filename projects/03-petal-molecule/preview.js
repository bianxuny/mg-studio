import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { rng, TAU, gauss } from '../../core/math.js';
import { layoutGarden, drawFlower, GARDEN } from './garden.js';
import { drawPetal, petalTones, PETAL_BLUES } from './petal.js';
import { loadMolecule } from './molecule.js';
import MOL from './assets/molecule.json';

const flowers = layoutGarden();
const mol = loadMolecule({ count: 2400 });
const LABEL_ALPHA = 0.55;   // 元素符号：淡一些，不抢花瓣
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
// 分子定位：宽度 = 花园内区（茎叶区域）在屏幕上的宽度；默认悬在茎叶顶端上方，
// 画面放不下时整体下沉，底部浮在后排茎叶之上（顶部留 6% 边距）
function molPlacement(iso, u, H = 1244) {
  const L = GARDEN.inner, [xl] = iso(-L, 0, L), [xr] = iso(L, 0, -L), [, yTop] = iso(-L, 0, -L);
  const stemTop = yTop - 12 * u;                          // 最远一排花的茎顶
  const [x0, y0, x1, y1] = mol.bbox, s = (xr - xl) / (x1 - x0);
  const labelPad = 6 * s;                                 // 元素符号比花瓣包围盒多出的高度
  const bottom = Math.max(stemTop - 4 * u, H * 0.06 + labelPad + (y1 - y0) * s);
  return { s, toS: (x, y) => [xl + (x - x0) * s, bottom - (y1 - y) * s] };
}
function molecule(ctx, { s, toS }, t = 0) {
  for (const p of mol.targets) {
    const bob = Math.sin(t * 1.1 + p.ph) * 0.25 * s;   // 浮动
    const [x, y] = toS(p.x, p.y);
    const tones = p.color ? petalTones(p.color) : PETAL_BLUES[Math.floor(p.z * PETAL_BLUES.length)];
    drawPetal(ctx, x, y + bob, 0.75 * s * p.size, p.angle, p.flip, tones, p.alpha);
  }
  const [ox, oy] = toS(0, 0), [x1] = toS(1, 0);
  ctx.save(); ctx.setTransform(x1 - ox, 0, 0, x1 - ox, ox, oy); ctx.globalAlpha = LABEL_ALPHA;
  for (const l of mol.labels) { ctx.fillStyle = l.fill; ctx.fill(l.path); }
  ctx.restore(); ctx.globalAlpha = 1;
}

// 起点：满园
{ const { ctx, iso, u } = stage(document.getElementById('start')); garden(ctx, iso, u, { head: 1, green: 1 }); }
// 过程示意：花头被吹走，茎叶保留；小花瓣在空中离散回旋
{
  const { ctx, W, H, iso, u } = stage(document.getElementById('mid'));
  garden(ctx, iso, u, { head: 0, green: 1 });
  const r = rng(21);
  for (let i = 0; i < 1800; i++) {
    const a = r() * TAU, rad = Math.pow(r(), 0.7);
    const x = W * 0.5 + Math.cos(a) * rad * W * 0.46 + gauss(r) * 14, y = H * 0.36 + Math.sin(a) * rad * H * 0.2 + gauss(r) * 10;
    drawPetal(ctx, x, y, 1.25 * u * (0.6 + r() * 0.6), r() * TAU, Math.cos(r() * TAU), PETAL_BLUES[i % 4], 0.2 + r() * 0.75);
  }
}
// 终点：茎叶保留，分子悬在茎叶上方、与茎叶同宽
{ const { ctx, iso, u } = stage(document.getElementById('end')); garden(ctx, iso, u, { head: 0, green: 1 }); molecule(ctx, molPlacement(iso, u)); }
// 分子局部放大
{
  const c = document.getElementById('zoom'), ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  const s = 34, toS = (x, y) => [c.width * 0.5 + (x - 52) * s, c.height * 0.5 + (y - 44) * s];
  molecule(ctx, { s, toS });
}
// 单片花瓣：正面 / 侧翻 / 背面 × 配色 × 不透明度
{
  const c = document.getElementById('petals'), ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  const rows = [PETAL_BLUES[0], PETAL_BLUES[3], petalTones('#009D9A'), petalTones('#8A3FFC'), petalTones('#DA1E28')];
  rows.forEach((tn, i) => [1, 0.35, -1].forEach((f, j) => drawPetal(ctx, 260 + j * 280, 130 + i * 205, 150, 0.25, f, tn, [1, 0.6, 0.3][j])));
}
// 原稿
{
  const c = document.getElementById('orig'), ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  const sc = c.height / MOL.viewBox[3]; ctx.setTransform(sc, 0, 0, sc, (c.width - MOL.viewBox[2] * sc) / 2, 0);
  for (const [d, fill] of MOL.paths) { ctx.fillStyle = fill; ctx.fill(new Path2D(d)); }
}
window.previewReady = true;
