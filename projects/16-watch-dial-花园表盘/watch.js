// ════════════════════════════════════════════════════════════════
//  花园表盘 · 只有一块黑色屏幕 + 屏幕里的圆形等距花圃
//  屏幕按 Apple Watch 45mm 屏幕比例 396:484（0.818）；去掉表壳、表冠、外阴影
//  花圃 = 世界坐标里一个圆（等距投影成椭圆），网格只画在这个圆里，花按半径由内向外疏、并向边缘淡出
//  配色：黑屏 + 系列蓝 + 药丸绿；无任何文字
// ════════════════════════════════════════════════════════════════
import { rng, clamp, lerp, TAU, DEG } from '../../core/math.js';
import { drawFlower } from '../../core/elements/garden.js';
import { drawIsoGrid } from '../../core/iso.js';

export const WATCH = {
  ratio: 396 / 484,     // 屏幕宽 / 高（Apple Watch 45mm）
  radius: 0.148,        // 屏幕圆角 / 屏宽
  face: '#0A0E14',      // 屏幕底色（近黑，带一点蓝）
  edge: 'rgba(0,0,0,0.20)',
  bedFill: 'rgba(255,255,255,0.030)',
  bedRim: 'rgba(255,255,255,0.11)',
  grid: '#96B9FF', gridAlpha: 0.22,
  R: 46,                // 花圃半径（世界单位，与 02 的花园同量级）
  count: 150,           // 花的数量（圆盘面积上均匀铺开）
  edgeFade: [0.74, 0.30],  // 半径 0.74 以内全实，到边缘淡到 0.30
  ring: '#4589FF', ring2: '#00CE70',
};

export function watchBox(cx, cy, h) {
  const w = h * WATCH.ratio, r = w * WATCH.radius;
  return { cx, cy, w, h, r, x: cx - w / 2, y: cy - h / 2 };
}

function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// 只有一块黑屏（没有表壳、没有表冠）
export function drawScreen(ctx, b) {
  ctx.save();
  rrect(ctx, b.x, b.y, b.w, b.h, b.r);
  ctx.fillStyle = WATCH.face; ctx.fill();
  ctx.lineWidth = Math.max(0.8, b.w * 0.0035); ctx.strokeStyle = WATCH.edge; ctx.stroke();
  ctx.restore();
}

export function clipScreen(ctx, b, fn) {
  ctx.save(); rrect(ctx, b.x, b.y, b.w, b.h, b.r); ctx.clip(); fn(); ctx.restore();
}

// 角度：0° = 12 点，顺时针
export const at = (cx, cy, r, deg) => [cx + r * Math.sin(deg * DEG), cy - r * Math.cos(deg * DEG)];

export function arc(ctx, cx, cy, r, a0, a1, color, w) {
  if (a1 - a0 <= 0.01) return;
  ctx.beginPath();
  ctx.arc(cx, cy, r, (a0 - 90) * DEG, (a1 - 90) * DEG);
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.stroke();
}

// ── 圆形花圃的配点：圆盘内均匀铺开（黄金角螺旋 + 扰动），远 → 近排序 ──
const BED = (() => {
  const rg = rng(31), N = WATCH.count, out = [];
  for (let i = 0; i < N; i++) {
    let r = Math.sqrt((i + 0.5) / N);
    r = Math.min(0.985, r * (0.93 + rg() * 0.14));
    const th = i * 2.39996323 + (rg() - 0.5) * 0.36;
    const v = rg();
    out.push({
      X: Math.cos(th) * r * WATCH.R, Z: Math.sin(th) * r * WATCH.R, rr: r,
      o: v < 0.14 ? 0 : v < 0.44 ? 0.5 : 1,
      s: 0.78 + rg() * 0.28,
      bend: Math.round((rg() - 0.5) * 8) / 5,
      stem: [0.85, 0.95, 1.05, 1.15][Math.floor(rg() * 4)],
      tone: rg() < 0.2 ? 1 : rg() < 0.25 ? -1 : 0,
      ph: rg() * TAU, sway0: (rg() - 0.5) * 4, birth: r,   // birth = 生长波从中心到边缘的时间（用半径）
    });
  }
  return out.sort((a, b) => (a.X + a.Z) - (b.X + b.Z));
})();
export const BED_POINTS = BED;

// 花圃的等距变换：以屏幕中心为世界原点，u = 每世界单位多少像素
export function bedIso(b, uFrac, oyFrac) {
  const u = b.w * uFrac;
  const ox = b.cx, oy = b.y + b.h * oyFrac;
  const C30 = Math.cos(Math.PI / 6), S30 = Math.sin(Math.PI / 6);
  const iso = (X, Y, Z) => [ox + (X - Z) * C30 * u, oy + ((X + Z) * S30 - Y) * u, X + Z];
  const A = (WATCH.R * 2 * C30) * u, B = (WATCH.R * 2 * S30) * u;   // 花圃椭圆的半轴
  return { u, ox, oy, iso, a: A, bb: B };
}

// 花圃地面（椭圆）+ 圆内网格 + 花 + 边缘细线
export function drawBed(ctx, b, { uFrac = 0.0095, oyFrac = 0.58, grid = true, alpha = 1 } = {}) {
  const G = bedIso(b, uFrac, oyFrac);
  // 地面
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.beginPath(); ctx.ellipse(G.ox, G.oy, G.a, G.bb, 0, 0, TAU);
  ctx.fillStyle = WATCH.bedFill; ctx.fill();
  if (grid) {
    ctx.save();
    ctx.beginPath(); ctx.ellipse(G.ox, G.oy, G.a, G.bb, 0, 0, TAU); ctx.clip();
    drawIsoGrid(ctx, G.iso, G.u, { extent: 84, color: WATCH.grid, alpha: WATCH.gridAlpha });
    ctx.restore();
  }
  // 花：远 → 近；边缘按半径淡出
  const [r0, a1] = WATCH.edgeFade;
  for (const fl of BED) {
    const k = fl.rr < r0 ? 1 : lerp(1, a1, clamp((fl.rr - r0) / (1 - r0)));
    drawFlower(ctx, fl, G.iso, G.u, { head: k * alpha, green: k * alpha });
  }
  // 花圃边线
  ctx.beginPath(); ctx.ellipse(G.ox, G.oy, G.a, G.bb, 0, 0, TAU);
  ctx.lineWidth = Math.max(0.8, b.w * 0.0028); ctx.strokeStyle = WATCH.bedRim; ctx.stroke();
  ctx.restore();
  return G;
}

export const DIALS = { garden: drawBed };

// ── 整幅画面：白底 + 一块黑屏（没有任何阴影、表壳）──
export function drawStage(ctx, W, H, { hFrac = 0.40, cyFrac = 0.455, dial } = {}) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
  const b = watchBox(W / 2, H * cyFrac, H * hFrac);
  drawScreen(ctx, b);
  clipScreen(ctx, b, () => drawBed(ctx, b, dial));
  return b;
}
