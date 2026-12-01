// 腿骨开花 —— 画面层（第 3 版：2D / 3D 腿骨 / 肋骨）
// 设计逻辑同 06「药丸开花」，承载物换成骨骼，且**等距地站在网格平面上**。
//   ?v=2d    用户 SVG 原件整平后当平面（白填充 + 一条中性深灰描边）
//   ?v=3d    多块骨头拼的腿骨（胫腓骨 + 踝 + 脚掌），管状扫掠
//   ?v=ribs  胸廓：低多边形网格（12 对肋骨 + 胸骨 + 脊柱），按面铺色
// 只做 Canvas 2D 平涂：白底 + 中性深灰描边 + 极浅的三档灰（按面的朝向分），无光照。
import { ACTS } from './timeline.js';
import { clamp, lerp, ss, TAU, DEG } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { tulipShapes } from '../../core/elements/tulip.js';
import { SVG_LEG, skeleton, ribMesh, sampleSkeleton, sampleMesh } from './leg.js';

export const CONFIG = {
  boneH: 62,            // 骨高（世界单位）—— 站在地面上
  outline: '#4A4F55',   // 中性深灰描边
  flowerK: 1.20,        // 每局部单位的像素（与 06 的花大小接近）
  minD2d: 3.6,          // 2D 版撒点的最小间距（SVG 单位）
  minD3d: 3.0,          // 3D 版撒点的最小间距（世界单位）
  ribsCount: 140,       // 肋骨版的撒点数
  flowerSeed: 191,
};

// 低多边形面片的三档灰：按面法线与镜头方向的夹角分（朝镜头 / 侧 / 背）
const CAM = [0.56, 0.62, 0.56];
const TONE = ['#FFFFFF', '#E4EAF0', '#C6D1DC'];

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
  const QS = new URLSearchParams(location.search);
  const NF = QS.has('n') ? +QS.get('n') : CONFIG.ribsCount;   // ?n=0 只看骨头
  const G = iso(0, 0, 0);                                  // 骨骼落脚点（等距网格原点）

  let flowers = [], drawBone = () => {};

  if (V === '2d') {
    // ── 2D：SVG 原件整平（去掉它原本的倾角），白填充 + 单条描边 ──
    const s2 = (CONFIG.boneH * u) / SVG_LEG.height;        // SVG 单位 → 像素
    const baseSvg = SVG_LEG.base;                           // 骨骼在 SVG 里的脚底中点
    const paths = SVG_LEG.bones.map(p => ({ fill: p.fill, path: new Path2D(p.d) }));

    drawBone = () => {
      ctx.save();
      ctx.translate(G[0], G[1]); ctx.scale(s2, s2);
      ctx.rotate(SVG_LEG.tilt * DEG);                        // 把原稿的倾斜转回来，骨头站直
      ctx.translate(-baseSvg[0], -baseSvg[1]);
      // 先描边再填充：内部的接缝被白色盖住，只剩外轮廓
      ctx.strokeStyle = CONFIG.outline; ctx.lineWidth = 4.2 / s2; ctx.lineJoin = 'round';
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
      const c = Math.cos(SVG_LEG.tilt * DEG), sn = Math.sin(SVG_LEG.tilt * DEG);
      const px = (x - baseSvg[0]) * s2, py = (y - baseSvg[1]) * s2;
      const sx = G[0] + c * px - sn * py, sy = G[1] + sn * px + c * py;
      const q = r();
      const sh = shape(1, 0, 1, 0);
      const f = { x, y, sx, sy, depth: 0, axisDepth: -1, kt: CONFIG.flowerK, st: 0,
        rot: ((x - baseSvg[0]) / 14) * 0.30 + (r() - 0.5) * 0.10, fy: 1,
        o: q < 0.15 ? 0 : q < 0.45 ? 0.5 : 1,
        bend: Math.round((r() - 0.5) * 6) / 5,
        stem: [0.8, 0.9, 1.0][Math.floor(r() * 3)],
        tone: r() < 0.2 ? 1 : r() < 0.25 ? -1 : 0,
        ph: r() * TAU };
      const sh2 = shape(f.o, f.bend, f.stem, f.tone);
      f.gx = sh2.ground[0]; f.gy = sh2.ground[1];
      void sh;
      flowers.push(f);
      const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(f);
    }
    flowers.sort((a, b) => a.sy - b.sy);
  } else {
    // ── 3D（腿骨 / 肋骨）：表面撒点 + 真实法线；背面先画、被骨挡住 ──
    const groups = V === 'ribs' ? ribMesh() : null;
    const pts = groups
      ? sampleMesh(groups, { count: NF, minD: CONFIG.minD3d, seed: CONFIG.flowerSeed })
      : sampleSkeleton({ minD: CONFIG.minD3d, seed: CONFIG.flowerSeed });
    const r = rngOf(CONFIG.flowerSeed + 1);

    for (const p of pts) {
      const [sx, sy, depth] = iso(p.X, p.Y, p.Z);
      // 生长方向：真实法线 + 一点向上（竖直骨头的花才不会横着长）
      const dX = p.nx * 0.85, dY = p.ny * 0.85 + 1.0, dZ = p.nz * 0.85;
      const dl = Math.hypot(dX, dY, dZ) || 1;
      const ux = dX / dl, uy = dY / dl, uz = dZ / dl;
      const dxs = (ux - uz) * Math.cos(Math.PI / 6) * u;
      const dys = ((ux + uz) * 0.5 - uy) * u;
      const sl = Math.hypot(dxs, dys) / u;
      const q = r();
      const f = {
        sx, sy, depth, axisDepth: p.ax + p.az, kt: CONFIG.flowerK,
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

    if (groups) {
      // ── 肋骨：每块骨一个 group。整组先铺"膨胀过的深灰"当轮廓，
      //    再按面朝向铺白/浅灰；背向镜头的一面直接剔除（封闭实体）。 ──
      const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
      const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
      const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

      const drawn = groups.map(g => {
        const faces = [];
        let dsum = 0;
        for (const [A, B, C] of g.tris) {
          const pa = iso(A[0], A[1], A[2]), pb = iso(B[0], B[1], B[2]), pc = iso(C[0], C[1], C[2]);
          let n = nrm(crs(sub(B, A), sub(C, A)));
          const cx = (A[0] + B[0] + C[0]) / 3, cy = (A[1] + B[1] + C[1]) / 3, cz = (A[2] + B[2] + C[2]) / 3;
          // 法线朝外（相对身体中轴）：统一绕向，避免三角形方向不一致
          if (n[0] * (A[0] + B[0] + C[0]) + n[2] * (A[2] + B[2] + C[2]) < 0) n = [-n[0], -n[1], -n[2]];
          const k = n[0] * CAM[0] + n[1] * CAM[1] + n[2] * CAM[2];
          dsum += (pa[2] + pb[2] + pc[2]) / 3;
          if (k <= 0.02) continue;                       // 背面剔除
          // 分档：胸骨是正对镜头的一块板 → 正面留白；其余（细骨）按"朝上/朝外"分两档，
          // 否则白底白面只剩一条描边，肋骨会读成线框图
          const tone = g.name === 'sternum' ? (k > 0.55 ? 0 : 1)
            : n[1] > 0.70 ? 0 : n[1] > 0.10 ? 1 : 2;
          faces.push({ p: [pa, pb, pc], tone, cx, cy, cz });
        }
        return { name: g.name, faces, depth: dsum / Math.max(1, g.tris.length) };
      }).filter(g => g.faces.length).sort((a, b) => a.depth - b.depth);

      const OUT = 1.5;                                  // 轮廓向外膨胀的像素
      drawBone = () => {
        ctx.lineJoin = 'round';
        for (const g of drawn) {
          // 轮廓：每个面沿重心方向外扩 OUT 像素，一次性填充 → 只留外缘
          ctx.beginPath();
          for (const { p } of g.faces) {
            const mx = (p[0][0] + p[1][0] + p[2][0]) / 3, my = (p[0][1] + p[1][1] + p[2][1]) / 3;
            for (let i = 0; i < 3; i++) {
              const dx = p[i][0] - mx, dy = p[i][1] - my, l = Math.hypot(dx, dy) || 1;
              const x = p[i][0] + (dx / l) * OUT, y = p[i][1] + (dy / l) * OUT;
              i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
            }
            ctx.closePath();
          }
          ctx.fillStyle = CONFIG.outline; ctx.fill();
          // 面：按朝向分三档白灰
          for (const { p, tone } of g.faces) {
            ctx.beginPath();
            ctx.moveTo(p[0][0], p[0][1]); ctx.lineTo(p[1][0], p[1][1]); ctx.lineTo(p[2][0], p[2][1]); ctx.closePath();
            ctx.fillStyle = TONE[tone]; ctx.fill();
          }
        }
      };
    } else {
      // ── 腿骨：管状扫掠。沿投影折线先描深灰边、再描白，内部的接缝被白色盖掉。 ──
      const parts = skeleton();
      const drawn = parts.map(part => ({
        part, pr: part.pts.map(q => iso(q[0], q[1], q[2])),
        depth: part.pts.reduce((s2, q) => s2 + q[0] + q[2], 0) / part.pts.length,
      })).sort((a, b) => a.depth - b.depth);
      const K = 1.2247;                                  // 等距下圆截面的放大系数
      drawBone = () => {
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (const { part, pr } of drawn) {
          for (const pass of ['outline', 'white']) {
            ctx.strokeStyle = pass === 'outline' ? CONFIG.outline : P.white;
            for (let i = 0; i < pr.length - 1; i++) {
              const w = part.r[i] * K * u * 2;
              ctx.lineWidth = pass === 'outline' ? w + 3.2 : w;
              ctx.beginPath(); ctx.moveTo(pr[i][0], pr[i][1]); ctx.lineTo(pr[i + 1][0], pr[i + 1][1]); ctx.stroke();
            }
          }
        }
      };
    }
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

    if (V !== '2d') {
      // 背面（depth 小于骨轴的花）先画，再画骨，再画正面的花
      for (const f of flowers) if (f.depth < f.axisDepth) drawTulip(f, t);
      drawBone();
      for (const f of flowers) if (f.depth >= f.axisDepth) drawTulip(f, t);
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
