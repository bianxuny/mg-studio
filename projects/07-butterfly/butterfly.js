// 花瓣蝴蝶：翅膀 = 用户 hudie.svg 的左右两条路径，用花瓣铺满；身体由代码补一条细线（原稿没有）；不要头和触角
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
  // 身体：一条细线（原稿没有，由代码补；不要头和触角）
  const body = [], by0 = hy - 130, by1 = hy + 150;
  for (let i = 0; i < 24; i++) { const t = i / 23, y = lerp(by0, by1, t), w = Math.sin(Math.PI * (0.1 + 0.9 * t)); body.push({ side: 0, x: hx + gauss(R) * 3, y, size: 1.0 + 0.45 * w, tone: pick(T.body), alpha: 0.95, flip: 0.9, ph: R() * TAU }); }
  return { wings, body, hinge: [hx, hy], bounds, span: bounds[2] - bounds[0], height: bounds[3] - bounds[1], bodyTop: by0, bodyBottom: by1 };
}

// ── 3D：蝴蝶局部坐标 (X 横向, Y 向前, Z 向上)；翅膀绕身体轴（Y 轴）由水平抬起 α（0 = 全开平铺，90° = 竖起合拢）──
// 把花瓣展平成列表，附上局部坐标，供动画逐帧摆放
export function bfPetals(B) {
  const [hx, hy] = B.hinge, ym = (B.bodyTop + B.bodyBottom) / 2, out = [];
  for (const wing of B.wings) for (const p of wing) out.push({ ...p, a: Math.abs(p.x - hx), f: ym - p.y, wing: true });
  for (const p of B.body) out.push({ ...p, a: 0, f: ym - p.y, wing: false });
  return { list: out, rootF: ym - hy, ym };
}

// pose = { alpha 翅膀抬起角, psi 偏航（绕竖直轴，0 = 头朝屏幕上方，-90° = 头朝右）, el 镜头仰角（90° = 正俯视，0 = 正侧视）, s = 每 SVG 单位像素 }
// 返回相对蝴蝶中心的屏幕偏移 sx, sy（像素）、深度 depth（越大越靠近镜头）、花瓣朝向 ang、宽度系数 flip
export function bfPlace(p, root, pose, o = {}) {
  const { alpha, psi, el, s } = pose, ca = Math.cos(alpha), sa = Math.sin(alpha), cp = Math.cos(psi), sp = Math.sin(psi), ce = Math.cos(el), se = Math.sin(el);
  const X = p.wing ? p.side * p.a * ca : 0, Z = p.wing ? p.a * sa : 0, Y = p.f;
  const proj = (X, Y, Z) => { const x1 = X * cp - Y * sp, y1 = X * sp + Y * cp; return [x1, -(y1 * se + Z * ce), -y1 * ce + Z * se]; };
  const [px, py, depth] = proj(X, Y, Z);
  let ang, flip;
  if (p.wing) {
    const [rx, ry] = proj(0, root, 0), dx = px - rx, dy = py - ry;
    ang = Math.atan2(dy, dx) + Math.PI / 2;
    const nx = -p.side * sa, nz = ca, n1y = nx * sp, dot = -ce * n1y + se * nz;      // 翅面法线 · 视线
    flip = p.flip * (0.3 + 0.7 * Math.abs(dot));
  } else {
    const [ax, ay] = proj(0, 1, 0); ang = Math.atan2(ay, ax) + Math.PI / 2; flip = p.flip;
  }
  o.sx = px * s; o.sy = py * s; o.depth = depth; o.ang = ang; o.flip = flip; return o;
}
