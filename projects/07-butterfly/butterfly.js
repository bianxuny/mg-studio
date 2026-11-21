// 花瓣蝴蝶：翅膀 = 用户 hudie.svg 的左右两条路径，用花瓣铺满；身体 + 触角由代码补一条细线（原稿没有）
// 扇动：两只翅膀各自绕身体中轴「合拢」（x 向中轴压缩 cosφ，翅尖略抬起），φ = 0 全开，φ ≈ 70° 几乎合拢
import SVG from './assets/butterfly.json';
import { rng, gauss, clamp, lerp, TAU } from '../../core/math.js';
import { drawPetal, petalTones } from '../../core/elements/petal.js';

const HUES = {
  edge: ['#002D9C', '#0043CE'], in: ['#0043CE', '#0F62FE'], mid: ['#0F62FE', '#4589FF'], out: ['#4589FF', '#78A9FF', '#A6C8FF'],
  green: ['#00CE70', '#00B260'], body: ['#002D9C', '#001D6C'],
};
const T = Object.fromEntries(Object.entries(HUES).map(([k, a]) => [k, a.map(petalTones)]));

export function loadButterfly({ count = 900, seed = 17, minD = 18 } = {}) {
  const paths = SVG.paths.map(([d]) => new Path2D(d));
  const ctx = document.createElement('canvas').getContext('2d');
  const inside = (p, x, y) => ctx.isPointInPath(p, x, y);
  // 每条路径的包围盒（栅格探测）
  const bb = paths.map(p => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let y = 0; y < 1024; y += 6) for (let x = 0; x < 1024; x += 6) if (inside(p, x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; });
  const order = bb.map((b, i) => [(b[0] + b[2]) / 2, i]).sort((a, b) => a[0] - b[0]).map(a => a[1]);   // 左翅在前
  const left = order[0], right = order[1];
  const bounds = [Math.min(bb[0][0], bb[1][0]), Math.min(bb[0][1], bb[1][1]), Math.max(bb[0][2], bb[1][2]), Math.max(bb[0][3], bb[1][3])];
  const hx = (bb[left][2] + bb[right][0]) / 2;                                    // 身体中轴
  // 两翅靠近中轴的纵向范围 → 身体位置
  let yTouch0 = 1e9, yTouch1 = -1e9;
  for (let y = bounds[1]; y < bounds[3]; y += 4) if (inside(paths[left], hx - 8, y) || inside(paths[right], hx + 8, y)) { yTouch0 = Math.min(yTouch0, y); yTouch1 = Math.max(yTouch1, y); }
  const hy = (yTouch0 + yTouch1) / 2;

  const R = rng(seed), pick = a => a[Math.floor(R() * a.length)];
  const wings = [left, right].map((pi, w) => {
    const side = w === 0 ? -1 : 1, path = paths[pi], [x0, y0, x1, y1] = bb[pi];
    const cand = [];
    for (let k = 0; k < 90000; k++) { const x = lerp(x0, x1, R()), y = lerp(y0, y1, R()); if (inside(path, x, y)) cand.push([x, y]); }
    const target = Math.round(count / 2), pts = [], cell = new Map(), C = 32;
    const near = (x, y) => { const gx = Math.floor(x / C), gy = Math.floor(y / C); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of cell.get(`${gx + i},${gy + j}`) || []) if ((p[0] - x) ** 2 + (p[1] - y) ** 2 < minD * minD) return true; return false; };
    // 先放边缘一圈（轮廓更清楚），再填内部
    const isEdge = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]].some(([dx, dy]) => !inside(path, x + dx * 22, y + dy * 22));
    const add = (x, y, edge) => { pts.push([x, y, edge]); const k = `${Math.floor(x / C)},${Math.floor(y / C)}`; if (!cell.has(k)) cell.set(k, []); cell.get(k).push([x, y]); };
    for (const [x, y] of cand) { if (pts.length >= target * 0.42) break; if (isEdge(x, y) && !near(x, y)) add(x, y, true); }
    for (const [x, y] of cand) { if (pts.length >= target) break; if (!near(x, y)) add(x, y, false); }
    const rMax = Math.max(...pts.map(p => Math.hypot(p[0] - hx, p[1] - hy)));
    return pts.map(([x, y, edge]) => {
      const r = Math.hypot(x - hx, y - hy) / rMax, q = R();
      const tone = edge ? (q < 0.12 ? pick(T.green) : pick(T.edge)) : r < 0.32 ? pick(T.in) : r < 0.62 ? pick(T.mid) : pick(T.out);
      return { side, x, y, r, edge, tone, alpha: edge ? 0.95 : 0.7 + R() * 0.3, size: (edge ? 1.1 : 1.0) * (0.85 + R() * 0.3), flip: 0.55 + R() * 0.45, ph: R() * TAU };
    });
  });
  // 身体 + 触角（原稿没有，由代码补）
  const body = [], by0 = hy - 120, by1 = hy + 150;
  for (let i = 0; i < 26; i++) { const t = i / 25, y = lerp(by0, by1, t), w = Math.sin(Math.PI * (0.15 + 0.85 * t)); body.push({ x: hx + gauss(R) * 4, y, ang: 0, size: 1.1 + 0.5 * w, tone: pick(T.body), alpha: 0.95, flip: 0.9, ph: R() * TAU }); }
  for (let i = 0; i < 6; i++) { const a = R() * TAU; body.push({ x: hx + Math.cos(a) * 10, y: by0 - 16 + Math.sin(a) * 10, ang: 0, size: 1.5, tone: pick(T.body), alpha: 1, flip: 1, ph: 0 }); }   // 头
  const antennae = [];
  for (const side of [-1, 1]) for (let i = 0; i < 9; i++) { const t = (i + 1) / 9; antennae.push({ side, x: hx + side * (28 * t + 38 * t * t), y: by0 - 24 - 96 * t + 20 * t * t, ang: side * (0.5 + 0.5 * t), size: 0.9, tone: pick(T.edge), alpha: 0.9 - 0.3 * t, flip: 0.8, ph: 0 }); }
  return { wings, body, antennae, hinge: [hx, hy], bounds, span: bounds[2] - bounds[0], height: bounds[3] - bounds[1], bodyTop: by0, bodyBottom: by1 };
}

// 画一只蝴蝶：(x, y) = 蝴蝶「身体底端中点」的屏幕位置；s = 每 SVG 单位的屏幕像素；rot = 整体旋转（弧度）；phi = 翅膀合拢角（弧度）
// petal = 花瓣长度（SVG 单位，默认 40）
export function drawButterfly(ctx, B, { x, y, s, rot = 0, phi = 0, alpha = 1, petal = 40 }) {
  const [hx] = B.hinge, ox = hx, oy = B.bodyBottom, c = Math.cos(rot), sn = Math.sin(rot), cp = Math.cos(phi), sp = Math.sin(phi);
  const at = (px, py) => { const dx = (px - ox) * s, dy = (py - oy) * s; return [x + dx * c - dy * sn, y + dx * sn + dy * c]; };
  const plen = petal * s;                                             // 花瓣长度（像素）
  // 翅膀：x 向中轴压缩，翅尖抬起；花瓣朝向 = 从中轴铰点指向它，花瓣变窄随 cosφ
  for (const wing of B.wings) for (const p of wing) {
    const dx = (p.x - hx), lift = Math.abs(dx) * sp * 0.22;
    const px = hx + dx * cp, py = p.y - lift;
    const dir = Math.atan2(py - B.hinge[1], px - hx);
    const [X, Y] = at(px, py);
    drawPetal(ctx, X, Y, plen * p.size, dir + Math.PI / 2 + rot, p.flip * (0.35 + 0.65 * cp), p.tone, p.alpha * alpha);
  }
  for (const p of B.antennae) { const [X, Y] = at(p.x, p.y); drawPetal(ctx, X, Y, plen * p.size * 0.9, p.ang + rot, p.flip, p.tone, p.alpha * alpha); }
  for (const p of B.body) { const [X, Y] = at(p.x, p.y); drawPetal(ctx, X, Y, plen * p.size, p.ang + rot, p.flip, p.tone, p.alpha * alpha); }
}
