// 花瓣蝴蝶：翅膀 = 用户 hudie.svg 的左右两条路径，用花瓣铺满；身体 = 代码补的一条细线（原稿没有；无头无触角）
// 翅膀外轮廓不加深：越靠边缘花瓣越疏、越小、越透明，边缘外还有飘散的花瓣（drift）
// 3D：局部坐标 (X 横向, Y 向前, Z 向上)；翅膀绕身体轴由水平抬起 α（0 = 全开平铺，90° = 竖起合拢）
import SVG from './assets/butterfly.json';
import { rng, gauss, clamp, lerp, TAU } from '../../core/math.js';
import { petalTones } from '../../core/elements/petal.js';

// 两套配色：蓝（系列蓝）/ 紫（系列紫）。由身体向外 深 → 浅
const PAL = {
  blue:   { in: ['#0043CE', '#0F62FE'], mid: ['#0F62FE', '#4589FF'], out: ['#4589FF', '#78A9FF', '#A6C8FF'], body: ['#002D9C', '#001D6C'] },
  purple: { in: ['#6929C4', '#8A3FFC'], mid: ['#8A3FFC', '#A56EFF'], out: ['#A56EFF', '#BE95FF', '#D4BBFF'], body: ['#491D8B', '#31135E'] },
  // 棱镜光谱：每个色相一套 深→浅（10 用）
  red:    { in: ['#E03131', '#FA5252'], mid: ['#FA5252', '#FF8787'], out: ['#FF8787', '#FFB3B3', '#FFD6D6'], body: ['#A51111', '#7A0B0B'] },
  orange: { in: ['#E8590C', '#FD7E14'], mid: ['#FD7E14', '#FF9F43'], out: ['#FF9F43', '#FFC078', '#FFE0BF'], body: ['#B34700', '#8A3600'] },
  gold:   { in: ['#D9A400', '#FFC53D'], mid: ['#FFC53D', '#FFD666'], out: ['#FFD666', '#FFE58F', '#FFF1BF'], body: ['#A67C00', '#806000'] },
  green:  { in: ['#099268', '#20C997'], mid: ['#20C997', '#51CFB1'], out: ['#51CFB1', '#8CE0CB', '#C3F0E4'], body: ['#057357', '#044F3C'] },
  cyan:   { in: ['#1098AD', '#22B8CF'], mid: ['#22B8CF', '#66D9E8'], out: ['#66D9E8', '#99E9F2', '#CCF5F8'], body: ['#0B7285', '#095663'] },
  violet: { in: ['#6741D9', '#9775FA'], mid: ['#9775FA', '#B197FC'], out: ['#B197FC', '#D0BFFF', '#E5DBFF'], body: ['#4B2FA8', '#37217D'] },
};

export function loadButterfly({ seed = 17, spacing = 14, drifters = 130, softEdge = 60, hues = 'blue', mirror = false } = {}) {
  const T = Object.fromEntries(Object.entries(PAL[hues]).map(([k, a]) => [k, a.map(petalTones)]));
  const paths = SVG.paths.map(([d]) => new Path2D(d));
  const ctx = document.createElement('canvas').getContext('2d');
  const inside = (p, x, y) => ctx.isPointInPath(p, x, y);
  const bb = paths.map(p => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let y = 0; y < 1024; y += 6) for (let x = 0; x < 1024; x += 6) if (inside(p, x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; });
  const order = bb.map((b, i) => [(b[0] + b[2]) / 2, i]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
  const left = order[0], right = order[1];
  const bounds = [Math.min(bb[0][0], bb[1][0]), Math.min(bb[0][1], bb[1][1]), Math.max(bb[0][2], bb[1][2]), Math.max(bb[0][3], bb[1][3])];
  const hx = (bb[left][2] + bb[right][0]) / 2;
  let yT0 = 1e9, yT1 = -1e9;
  for (let y = bounds[1]; y < bounds[3]; y += 4) if (inside(paths[left], hx - 8, y) || inside(paths[right], hx + 8, y)) { yT0 = Math.min(yT0, y); yT1 = Math.max(yT1, y); }
  const hy = (yT0 + yT1) / 2;

  const R = rng(seed), pick = a => a[Math.floor(R() * a.length)];
  const DIRS = Array.from({ length: 8 }, (_, i) => [Math.cos((i * TAU) / 8), Math.sin((i * TAU) / 8)]);
  // 到轮廓的距离 + 朝外方向（8 个方向探测）
  const edge = (path, x, y) => { let best = 100, bx = 0, by = 0; for (const [dx, dy] of DIRS) for (let d = 6; d <= 96; d += 6) if (!inside(path, x + dx * d, y + dy * d)) { if (d < best) { best = d; bx = dx; by = dy; } break; } return { d: best, nx: bx, ny: by }; };

  const wings = [left, right].map((pi, w) => {
    const side = w === 0 ? -1 : 1, path = paths[pi], [x0, y0, x1, y1] = bb[pi], pts = [];
    for (let gy = y0; gy <= y1; gy += spacing) for (let gx = x0; gx <= x1; gx += spacing) {
      const x = gx + (R() - 0.5) * spacing * 0.95, y = gy + (R() - 0.5) * spacing * 0.95;
      if (!inside(path, x, y)) continue;
      const ed = edge(path, x, y), e = clamp(ed.d / softEdge);
      if (R() > lerp(0.4, 1, Math.pow(e, 0.5))) continue;                      // 越靠边缘越稀疏（内部保持实心）
      const push = (1 - e) * R() * 26;                                          // 边缘的花瓣向外散开一些
      pts.push({ x: x + ed.nx * push, y: y + ed.ny * push, e, nx: ed.nx, ny: ed.ny });
    }
    const rMax = Math.max(...pts.map(p => Math.hypot(p.x - hx, p.y - hy)));
    const mk = (p, extra) => {
      const r = Math.hypot(p.x - hx, p.y - hy) / rMax, e = p.e;
      const tone = e < 0.35 ? pick(T.out) : r < 0.3 ? pick(T.in) : r < 0.6 ? pick(T.mid) : pick(T.out);
      return { side, x: p.x, y: p.y, r, e, tone, alpha: lerp(0.28, 1, Math.pow(e, 0.7)) * (0.85 + R() * 0.15), size: lerp(0.75, 1, e) * (0.85 + R() * 0.3), flip: 0.55 + R() * 0.45, ph: R() * TAU, lag: Math.pow(1 - e, 1.5) * 0.16, drift: false, ...extra };
    };
    const out = pts.map(p => mk(p));
    // 边缘外飘散的花瓣：很淡很小，飞行时拖在后面
    const rim = pts.filter(p => p.e < 0.3);
    for (let i = 0; i < Math.round(drifters / 2) && rim.length; i++) {
      const p = pick(rim), dist = 25 + R() * 95;
      out.push(mk({ x: p.x + p.nx * dist + gauss(R) * 10, y: p.y + p.ny * dist + gauss(R) * 10, e: 0 }, { alpha: 0.08 + R() * 0.22, size: 0.5 + R() * 0.3, lag: 0.12 + R() * 0.25, drift: true }));
    }
    return out;
  });
  // 左右完全对称：只用左翼，把花瓣镜像到右翼（原稿两翼略有差别，静止时容易被看成「歪」）
  if (mirror) wings[1] = wings[0].map(p => ({ ...p, side: 1, x: 2 * hx - p.x, nx: -p.nx }));
  // 身体：一条细线
  const body = [], by0 = hy - 130, by1 = hy + 150;
  for (let i = 0; i < 24; i++) { const t = i / 23, y = lerp(by0, by1, t), w = Math.sin(Math.PI * (0.1 + 0.9 * t)); body.push({ side: 0, x: hx + gauss(R) * 3, y, e: 1, size: 1.0 + 0.45 * w, tone: pick(T.body), alpha: 0.95, flip: 0.9, ph: R() * TAU, lag: 0, drift: false }); }
  return { wings, body, hinge: [hx, hy], bounds, span: bounds[2] - bounds[0], height: bounds[3] - bounds[1], bodyTop: by0, bodyBottom: by1 };
}

export function bfPetals(B) {
  const [hx, hy] = B.hinge, ym = (B.bodyTop + B.bodyBottom) / 2, out = [];
  for (const wing of B.wings) for (const p of wing) out.push({ ...p, a: Math.abs(p.x - hx), f: ym - p.y, wing: true });
  for (const p of B.body) out.push({ ...p, a: 0, f: ym - p.y, wing: false });
  return { list: out, rootF: ym - hy, ym };
}

// ── 摆放 ──
// pose = { alpha 翅膀抬起角, right/fwd/up 蝴蝶在世界里的三个单位向量（世界：X, Y 向上, Z；等距相机从 (1,1,1) 方向看），s 每 SVG 单位像素, el 相机仰角（35.26° = 与地面等距一致；调高更接近俯视）}
// 输出：sx, sy 相对蝴蝶中心的屏幕偏移（像素）、depth（越大越靠近镜头）、ang 花瓣朝向、flip 宽度系数
const K = Math.sqrt(1.5);                                   // 等距缩放（与 core/iso.js 一致）
export function bfPlace(p, root, pose, o = {}) {
  const { alpha, right, fwd, up, s, el } = pose, ca = Math.cos(alpha), sa = Math.sin(alpha), ce = Math.cos(el), se = Math.sin(el);
  const W = (X, Y, Z) => [X * right[0] + Y * fwd[0] + Z * up[0], X * right[1] + Y * fwd[1] + Z * up[1], X * right[2] + Y * fwd[2] + Z * up[2]];
  const cam = w => { const xp = (w[0] - w[2]) / Math.SQRT2, zp = (w[0] + w[2]) / Math.SQRT2; return [K * xp, K * (zp * se - w[1] * ce), zp * ce + w[1] * se]; };
  const X = p.wing ? p.side * p.a * ca : 0, Z = p.wing ? p.a * sa : 0, Y = p.f;
  const [px, py, depth] = cam(W(X, Y, Z));
  let ang, flip;
  if (p.wing) {
    const [rx, ry] = cam(W(0, root, 0)); ang = Math.atan2(py - ry, px - rx) + Math.PI / 2;
    const nx = -p.side * sa, nz = ca, n = W(nx, 0, nz), dot = (n[0] * ce / Math.SQRT2 + n[1] * se + n[2] * ce / Math.SQRT2);   // 翅面法线 · 视线
    flip = p.flip * (0.3 + 0.7 * Math.abs(dot));
  } else { const [ax, ay] = cam(W(0, 1, 0)); ang = Math.atan2(ay, ax) + Math.PI / 2; flip = p.flip; }
  o.sx = px * s; o.sy = py * s; o.depth = depth; o.ang = ang; o.flip = flip; return o;
}
