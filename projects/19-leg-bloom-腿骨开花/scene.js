// 腿骨开花 —— 画面层（第 2 版：2D / 3D 两个方案）
// 设计逻辑同 06「药丸开花」，承载物换成腿骨，且**等距地站在网格平面上**。
//   ?v=2d  用用户 SVG 原件整平后当平面（白填充 + 一条中性深灰描边），花按 2D 位置贴上
//   ?v=3d  把腿骨建成车削体（胫骨 + 腓骨 + 膝部膨大），花按真实法线贴在表面上（有前后遮挡）
// 只做 Canvas 2D 平涂：白填充 + 深灰描边，无光照。
import { ACTS } from './timeline.js';
import { clamp, lerp, ss, TAU, DEG } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { tulipShapes } from '../../core/elements/tulip.js';
import { SVG_LEG, LEG3D, lathePoint, sampleLeg } from './leg.js';

export const CONFIG = {
  boneH: 62,            // 骨高（世界单位）—— 站在地面上
  outline: '#4A4F55',   // 中性深灰描边
  flowerK: 1.20,        // 每局部单位的像素（与 06 的花大小接近）
  minD2d: 3.6,          // 2D 版撒点的最小间距（SVG 单位）
  minD3d: 3.0,          // 3D 版撒点的最小间距（世界单位）
  flowerSeed: 191,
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
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  const V = new URLSearchParams(location.search).get('v') || '2d';
  const G = iso(0, 0, 0);                                  // 骨骼落脚点（等距网格原点）
  const A = ACTS;

  let flowers = [], drawBone = () => {};

  if (V === '2d') {
    // ── 2D：SVG 原件整平（去掉它原本的倾角），白填充 + 单条描边 ──
    const s2 = (CONFIG.boneH * u) / SVG_LEG.height;        // SVG 单位 → 像素
    const baseSvg = SVG_LEG.base;                            // 骨骼在 SVG 里的脚底中点
    const paths = SVG_LEG.bones.map(p => ({ fill: p.fill, path: new Path2D(p.d) }));

    drawBone = () => {
      ctx.save();
      ctx.translate(G[0], G[1]); ctx.scale(s2, s2);
      ctx.rotate(SVG_LEG.tilt * DEG);                        // 把原稿的倾斜转回来，骨头站直
      ctx.translate(-baseSvg[0], -baseSvg[1]);
      // 先描边再填充：内部的接缝被白色盖住，只剩外轮廓
      ctx.strokeStyle = CONFIG.outline; ctx.lineWidth = 4.2 / s2 * 1.0; ctx.lineJoin = 'round';
      for (const p of paths) ctx.stroke(p.path);
      ctx.fillStyle = P.white;
      for (const p of paths) ctx.fill(p.path);
      ctx.restore();
    };

    // 花：在骨骼形状里撒点（SVG 坐标），向上生长，两侧微张
    const hit = document.createElement('canvas').getContext('2d');
    const inBone = (x, y) => paths.some(p => hit.isPointInPath(p.path, x, y));
    const [vx, vy, vw, vh] = SVG_LEG.viewBox;
    const r = rngOf(CONFIG.flowerSeed);
    const CELL = 8, cells = new Map();
    const near = (x, y, min) => {
      const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
        for (const p of cells.get(`${gx + i},${gy + j}`) || []) if ((p.x - x) ** 2 + (p.y - y) ** 2 < min * min) return true;
      return false;
    };
    for (let tries = 0; tries < 40000 && flowers.length < 190; tries++) {
      const x = vx + r() * vw, y = vy + r() * vh;
      if (!inBone(x, y)) continue;
      if (near(x, y, CONFIG.minD2d)) continue;
      const q = r();
      const sh = shape(1, Math.round((r() - 0.5) * 6) / 5, [0.8, 0.9, 1.0][Math.floor(r() * 3)], q < 0.2 ? 1 : q < 0.25 ? -1 : 0);
      // SVG 坐标 → 屏幕（与 drawBone 同一变换）
      const c = Math.cos(SVG_LEG.tilt * DEG), sn = Math.sin(SVG_LEG.tilt * DEG);
      const px = (x - baseSvg[0]) * s2, py = (y - baseSvg[1]) * s2;
      const sx = G[0] + c * px - sn * py, sy = G[1] + sn * px + c * py;
      const f = { x, y, sx, sy, kt: CONFIG.flowerK, rot: ((x - SVG_LEG.base[0]) / 14) * 0.30 + (r() - 0.5) * 0.10,
        o: sh.o, bend: 0, stem: 0, tone: 0, ph: r() * TAU, gx: sh.ground[0], gy: sh.ground[1] };
      f.o = q < 0.15 ? 0 : q < 0.45 ? 0.5 : 1;
      f.bend = Math.round((r() - 0.5) * 6) / 5;
      f.stem = [0.8, 0.9, 1.0][Math.floor(r() * 3)];
      f.tone = r() < 0.2 ? 1 : r() < 0.25 ? -1 : 0;
      flowers.push(f);
      const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(f);
    }
    flowers.sort((a, b) => a.sy - b.sy);
  } else {
    // ── 3D：车削体轮廓 + 表面撒点（真法线）──
    const pts = sampleLeg({ minD: CONFIG.minD3d, seed: CONFIG.flowerSeed });
    const r = rngOf(CONFIG.flowerSeed + 1);
    for (const p of pts) {
      const [sx, sy, depth] = iso(p.X, p.Y, p.Z);
      // 生长方向：真实法线 + 一点向上（否则竖直骨头的花会横着长）
      const dX = p.nx * 0.85, dY = p.ny * 0.85 + 1.0, dZ = p.nz * 0.85;
      const dl = Math.hypot(dX, dY, dZ) || 1;
      const ux = dX / dl, uy = dY / dl, uz = dZ / dl;
      // 投影到屏幕，得到花在屏幕上的倾角与透视缩短
      const dxs = (ux - uz) * Math.cos(Math.PI / 6) * u;
      const dys = ((ux + uz) * 0.5 - uy) * u;
      const sl = Math.hypot(dxs, dys) / u;                  // ≈0.5（正对镜头）… 1（侧面）
      const q = r();
      const f = {
        sx, sy, depth, kt: CONFIG.flowerK,
        rot: Math.atan2(dys, dxs) + Math.PI / 2,
        fy: lerp(0.62, 1, clamp((sl - 0.55) / 0.45)),
        o: q < 0.15 ? 0 : q < 0.45 ? 0.5 : 1,
        bend: Math.round((r() - 0.5) * 6) / 5,
        stem: [0.8, 0.9, 1.0][Math.floor(r() * 3)],
        tone: r() < 0.2 ? 1 : r() < 0.25 ? -1 : 0,
        ph: r() * TAU,
      };
      const sh = shape(f.o, f.bend, f.stem, f.tone);
      f.gx = sh.ground[0]; f.gy = sh.ground[1];
      flowers.push(f);
    }
    flowers.sort((a, b) => a.depth - b.depth);

    // 轮廓：每个车削体画一条闭合路径（左右包络 + 上下椭圆盖）
    const silh = (bone) => {
      const N = 40, A_ = [], B_ = [], Ys = [];
      for (let i = 0; i <= N; i++) {
        const t = lerp(bone.t0, bone.t1, i / N);
        const y = LEG3D.H * t, rad = bone.r(t);
        const bend = LEG3D.bow * Math.sin(Math.PI * t) * 0.35;
        const [sx, sy] = iso(bone.dx + bend, y, bone.dz);
        const a = 1.2247 * rad * u, b = 0.7071 * rad * u;
        A_.push([sx - a, sy, sx, sy, a, b]);
      }
      const p2 = new Path2D();
      p2.moveTo(A_[0][0], A_[0][1]);
      for (const q2 of A_) p2.lineTo(q2[0], q2[1]);
      const top = A_[A_.length - 1];
      p2.ellipse(top[2], top[3], top[4], top[5], 0, Math.PI, 0, true);   // 顶盖：左 → 上 → 右
      for (let i = A_.length - 1; i >= 0; i--) p2.lineTo(A_[i][2] + A_[i][4], A_[i][3]);
      const bot = A_[0];
      p2.ellipse(bot[2], bot[3], bot[4], bot[5], 0, 0, Math.PI, true);   // 底盖：右 → 下 → 左
      p2.closePath();
      return p2;
    };
    const tibia = silh(LEG3D.tibia), fibula = silh(LEG3D.fibula);
    drawBone = () => {
      ctx.fillStyle = P.white; ctx.fill(tibia); ctx.fill(fibula);
      ctx.strokeStyle = CONFIG.outline; ctx.lineWidth = 2.0; ctx.lineJoin = 'round';
      ctx.stroke(tibia); ctx.stroke(fibula);
    };
  }
  console.log(`[leg-bloom] v=${V} flowers=${flowers.length}`);

  function drawTulip(f, t) {
    const sh = shape(f.o, f.bend, f.stem, f.tone);
    const sway = 1.1 * Math.sin(t * 1.1 + f.ph);
    ctx.save();
    ctx.translate(f.sx, f.sy);
    ctx.rotate(f.rot + sway * DEG * 0.3);
    ctx.scale(f.kt, f.kt * (f.fy || 1));
    ctx.translate(-f.gx, -f.gy);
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
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });

    if (V === '3d') {
      // 背面（depth 小于骨轴的花）先画，再画骨，再画正面的花
      const dz = LEG3D.tibia.dz + 0;
      for (const f of flowers) if (f.depth < dz) drawTulip(f, t);
      drawBone();
      for (const f of flowers) if (f.depth >= dz) drawTulip(f, t);
    } else {
      drawBone();
      for (const f of flowers) drawTulip(f, t);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }
  return { render };
}

// 简单的确定性随机（避免依赖 core 的 rng 签名）
function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
