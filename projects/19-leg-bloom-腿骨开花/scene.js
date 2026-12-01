// 腿骨开花 —— 画面层（第 1 版：静态构图）
// 设计逻辑同 06「药丸开花」：把承载物换成一整张 DR 风格的腿部胶片（用户矢量原件），
// 蓝色郁金香从胶片表面长出来，沿各自的「表面法线」朝外（顶部朝上、两侧斜展、靠近镜头的一面透视缩短）。
// 这一版只摆静态：胶片 + 满开的花，用来确认密度、尺寸与位置。
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, TAU, DEG } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { tulipShapes } from '../../core/elements/tulip.js';
import LEG from './assets/leg.json';

export const CONFIG = {
  legScale: 3.30,        // 每个 SVG 单位多少像素（胶片约占画面高度的 1/3）
  cy: 0.455,             // 胶片中心在画面里的高度（占画面）
  flowerSize: 0.40,      // 花相对胶片的尺寸（同 06 的比例感）
  minD: 5.2,             // 花之间的最小间距（SVG 单位）
  boneBoost: 1.9,        // 骨头上比暗底密多少倍
  backAlpha: 0.78,
};

const cache = new Map();
function shape(o, bend, stem, tone) {
  const key = `${o}|${bend}|${stem}|${tone}`;
  if (!cache.has(key)) {
    const T = tulipShapes(o, { bend, stem, tone }), groups = {};
    for (const p of T.parts) (groups[p.layer] ||= []).push({ ...p, path: new Path2D(p.d) });
    cache.set(key, { ...T, groups });
  }
  return cache.get(key);
}

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  const A = ACTS;

  // ── 胶片：SVG 原件（保持它本身的微微倾斜），整体当作一块立着的平面 ──
  const [vx, vy, vw, vh] = LEG.viewBox;
  const k = CONFIG.legScale;                              // SVG 单位 → 像素
  const cx = W / 2, cy = H * CONFIG.cy;
  const toS = (x, y) => [cx + (x - vw / 2) * k, cy + (y - vh / 2) * k];
  const paths = LEG.paths.map(p => ({ fill: p.fill, path: new Path2D(p.d) }));
  const filmPath = paths[0].path;                          // 第一条 = 整块暗底胶片
  const bones = paths.slice(1);

  // 隐藏画布做命中测试（判断某个 SVG 坐标是不是在胶片里 / 在骨头上）
  const hit = document.createElement('canvas').getContext('2d');
  const inPath = (p, x, y) => hit.isPointInPath(p, x, y);
  const onFilm = (x, y) => inPath(filmPath, x, y);
  const onBone = (x, y) => bones.some(b => inPath(b.path, x, y));

  // ── 花：在胶片上撒点（骨头上更密），最小间距约束 ──
  const r = rng(191);
  const CELL = 8, cells = new Map();
  const near = (x, y, min) => {
    const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
      for (const p of cells.get(`${gx + i},${gy + j}`) || []) if ((p.x - x) ** 2 + (p.y - y) ** 2 < min * min) return true;
    return false;
  };
  const flowers = [];
  // 到胶片轮廓的距离（8 方向探测，只看到 24 单位以内）→ 决定密度：边缘密、中间疏
  const DIRS = Array.from({ length: 8 }, (_, i) => [Math.cos((i * TAU) / 8), Math.sin((i * TAU) / 8)]);
  const edgeDist = (x, y) => {
    let best = 24;
    for (const [dx, dy] of DIRS) for (let d = 4; d <= 24; d += 4) if (!onFilm(x + dx * d, y + dy * d)) { if (d < best) best = d; break; }
    return best;
  };
  for (let tries = 0; tries < 60000 && flowers.length < 260; tries++) {
    const x = vx + r() * vw, y = vy + r() * vh;
    if (!onFilm(x, y)) continue;
    const bone = onBone(x, y);
    const e = clamp(edgeDist(x, y) / 26);                   // 0 = 贴边，1 = 内部
    const p = bone ? 0.92 : lerp(0.10, 0.52, Math.pow(1 - e, 1.6));
    if (r() > p) continue;
    const min = CONFIG.minD * (bone ? 0.85 : 1.30);
    if (near(x, y, min)) continue;
    const q = r();
    const f = {
      x, y, bone, s: 0.70 + r() * 0.34,
      o: q < 0.15 ? 0 : q < 0.45 ? 0.5 : 1,
      bend: Math.round((r() - 0.5) * 6) / 5,
      stem: [0.8, 0.9, 1.0][Math.floor(r() * 3)],
      tone: r() < 0.2 ? 1 : r() < 0.25 ? -1 : 0,
      ph: r() * TAU,
    };
    flowers.push(f);
    const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(f);
  }
  console.log('[leg-bloom] flowers', flowers.length, 'on bone', flowers.filter(f => f.bone).length);

  // 每朵花的屏幕姿态：根点 = 胶片上的那个点；向上生长，离中线越远越往两边斜展
  for (const f of flowers) {
    const [sx, sy] = toS(f.x, f.y);
    const dx = (f.x - vw / 2) / (vw / 2);                  // -1…1
    const rot = dx * 0.34 + (r() - 0.5) * 0.10;            // 以「胶片法线朝上」为基准，两侧微张
    const sh = shape(1, f.bend, f.stem, f.tone);
    Object.assign(f, { sx, sy, rot, kt: CONFIG.flowerSize * k * f.s, gx: sh.ground[0], gy: sh.ground[1], L: sh.L });
  }
  flowers.sort((a, b) => a.y - b.y);                        // 上 → 下（远的先画）

  function drawTulip(f, t, dark) {
    const sh = shape(f.o, f.bend, f.stem, f.tone);
    const sway = 1.1 * Math.sin(t * 1.1 + f.ph);
    ctx.save();
    ctx.translate(f.sx, f.sy); ctx.rotate(f.rot + sway * DEG * 0.35);
    ctx.scale(f.kt, f.kt); ctx.translate(-f.gx, -f.gy);
    for (const g of ['leafL', 'stem', 'leafR', 'inner', 'back', 'sideL', 'sideR', 'front'])
      for (const p of sh.groups[g] || []) {
        if (p.stroke) { ctx.strokeStyle = p.stroke; ctx.lineWidth = p.width; ctx.lineCap = 'round'; ctx.stroke(p.path); }
        else { ctx.fillStyle = p.fill; ctx.fill(p.path); }
      }
    ctx.restore();
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawIsoGrid(ctx, new createIso(W, H, { originX: 0.5, originY: 0.7 }).iso, u, { extent: 84, color: P.grid });

    // 胶片（SVG 原件，按比例缩放）
    ctx.save();
    ctx.translate(cx - (vw / 2) * k, cy - (vh / 2) * k); ctx.scale(k, k);
    for (const p of paths) { ctx.fillStyle = p.fill; ctx.fill(p.path); }
    ctx.restore();

    for (const f of flowers) drawTulip(f, t, false);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }
  return { render };
}
