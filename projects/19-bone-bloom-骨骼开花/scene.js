// 腿骨开花 —— 画面层（第 4 版：动画）
// 设计逻辑同 06「药丸开花」，承载物换成骨骼，等距地站在网格平面上。
//   ?v=ribs  胸廓（默认）：低多边形网格；花只长在 12 对肋骨上，胸骨与脊柱不长花
//   ?v=vine  爬山虎：藤蔓从底部绕胸廓往上缠，最后长满
//   ?v=3d    腿骨骨架（静态对照）
//   ?v=2d    用户 SVG 原件整平（静态对照）
// 节奏：生长（自下而上）→ 盛开 → 花瓣脱落 → 绕胸廓回旋 → 茎叶消散
// 只做 Canvas 2D 平涂：白底 + 中性深灰描边 + 极浅的三档灰（按面的朝向分），无光照。
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, backOut, TAU, DEG } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { tulipShapes } from '../../core/elements/tulip.js';
import { drawPetal, petalTones, PETAL_BLUES } from '../../core/elements/petal.js';
import { SVG_LEG, skeleton, sampleSkeleton, sampleMesh } from './leg.js';
import { ribMesh, ribLines } from './ribcage.js';
import { createVines } from '../../core/elements/vine.js';

export const CONFIG = {
  boneH: 62,            // 骨高（世界单位）
  outline: '#4A4F55',   // 中性深灰描边
  flowerK: 1.20,        // 每局部单位的像素（与 06 的花大小接近）
  minD2d: 3.6,          // 2D 版撒点的最小间距（SVG 单位）
  minD3d: 1.80,         // 3D 版撒点的最小间距（世界单位）
  ribsCount: 560,       // 肋骨版的撒点数（只撒在肋骨上）
  flowerSeed: 191,
  backAlpha: 0.72,      // 背面的花整体不透明度（远淡近实）
  petalsPer: 6,         // 每朵花脱落的花瓣数
  leafBits: 2,          // 每朵花消散时碎出的绿色小叶片数
  // ── 出骨 ──
  appearDur: 1.50,      // 从上到下扫完的时长
  appearSpan: 0.26,     // 单块骨淡入的时长
  appearDrop: 16,       // 出现时从上方落下的像素
  boneAlpha: 1.0,
};

// 低多边形面片的三档灰：按面法线分（朝上 / 斜面 / 侧面）
const CAM = [0.577, 0.577, 0.577];   // 等距镜头方向（+X +Y +Z）
const TONE = ['#FFFFFF', '#EDF1F5', '#D3DCE5'];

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
  const { iso, u, OX, OY } = createIso(W, H, { originX: 0.5, originY: 0.635 });
  const QS = new URLSearchParams(location.search);
  const V = QS.get('v') || 'ribs';
  const NF = QS.has('n') ? +QS.get('n') : CONFIG.ribsCount;
  const G = iso(0, 0, 0);                                  // 骨骼落脚点（等距网格原点）

  let flowers = [], petals = [], drawVine = () => {}, drawBone = () => {};
  // 每块骨单独烘一张小位图（按自己的包围盒裁剪）：出骨时能按高度一节节出现，
  // 每帧只是几十次 drawImage，比每帧重画 1 万个三角面省得多。
  function bakeBones(groups) {
  // ── 骨：每块骨单独烘一张小位图（按自己的包围盒裁剪）──
  // 这样「出骨」可以按高度一节节出现，「张合」可以每块骨用自己的相位缩放。
  // 每帧只是几十次 drawImage，比每帧重画 1 万个三角面省得多。
  const bones = [];
  {
    const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

    const drawn = groups.map(g => {
      // 本组的重心：用来统一三角形的绕向（朝外）
      let gx = 0, gy = 0, gz = 0, n = 0;
      for (const [A, B, Cc] of g.tris) { gx += A[0] + B[0] + Cc[0]; gy += A[1] + B[1] + Cc[1]; gz += A[2] + B[2] + Cc[2]; n += 3; }
      gx /= n; gy /= n; gz /= n;

      const faces = [];
      let dsum = 0, ytop = -Infinity;
      for (const [A, B, Cc] of g.tris) {
        const pa = iso(A[0], A[1], A[2]), pb = iso(B[0], B[1], B[2]), pc = iso(Cc[0], Cc[1], Cc[2]);
        let nn = nrm(crs(sub(B, A), sub(Cc, A)));
        const cx = (A[0] + B[0] + Cc[0]) / 3, cy = (A[1] + B[1] + Cc[1]) / 3, cz = (A[2] + B[2] + Cc[2]) / 3;
        // 朝外：与「重心 → 面心」同向（比用世界轴更稳，顶面不会翻转）
        if (nn[0] * (cx - gx) + nn[1] * (cy - gy) + nn[2] * (cz - gz) < 0) nn = [-nn[0], -nn[1], -nn[2]];
        const k = nn[0] * CAM[0] + nn[1] * CAM[1] + nn[2] * CAM[2];
        dsum += (pa[2] + pb[2] + pc[2]) / 3;
        ytop = Math.max(ytop, A[1], B[1], Cc[1]);
        if (k <= 0.02) continue;                       // 背面剔除
        const tone = nn[1] > 0.70 ? 0 : nn[1] > 0.10 ? 1 : 2;
        faces.push({ p: [pa, pb, pc], tone });
      }
      return { name: g.name, faces, depth: dsum / Math.max(1, g.tris.length), yw: gy, ytop };      }).filter(g => g.faces.length).sort((a, b) => a.depth - b.depth);

    const OUT = 1.5;
    for (const g of drawn) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const { p } of g.faces) for (const q of p) {
        if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0];
        if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1];
      }
      const pad = 5;
      x0 = Math.floor(x0 - pad); y0 = Math.floor(y0 - pad);
      const cw = Math.ceil(x1 + pad) - x0, ch = Math.ceil(y1 + pad) - y0;
      if (!(cw > 0 && ch > 0)) continue;
      const cv = document.createElement('canvas');
      cv.width = cw; cv.height = ch;
      const c2 = cv.getContext('2d');
      c2.translate(-x0, -y0); c2.lineJoin = 'round';

      c2.beginPath();
      for (const { p } of g.faces) {
        const mx = (p[0][0] + p[1][0] + p[2][0]) / 3, my = (p[0][1] + p[1][1] + p[2][1]) / 3;
        for (let i = 0; i < 3; i++) {
          const dx = p[i][0] - mx, dy = p[i][1] - my, l = Math.hypot(dx, dy) || 1;
          const x = p[i][0] + (dx / l) * OUT, y = p[i][1] + (dy / l) * OUT;
          i ? c2.lineTo(x, y) : c2.moveTo(x, y);
        }
        c2.closePath();
      }
      c2.fillStyle = CONFIG.outline; c2.fill();
      for (const { p, tone } of g.faces) {
        c2.beginPath();
        c2.moveTo(p[0][0], p[0][1]); c2.lineTo(p[1][0], p[1][1]); c2.lineTo(p[2][0], p[2][1]); c2.closePath();
        c2.fillStyle = TONE[tone]; c2.fill();
      }
      bones.push({ name: g.name, canvas: cv, ox: x0, oy: y0, ytop: g.ytop });
    }
  }

  // 出骨的顺序：按每块骨的最高点，从最上面排到最下面
  {
    let lo = Infinity, hi = -Infinity;
    for (const b of bones) { if (b.ytop < lo) lo = b.ytop; if (b.ytop > hi) hi = b.ytop; }
    for (const b of bones) b.rank = (hi - b.ytop) / Math.max(1e-6, hi - lo);
  }

  drawBone = t => {
    for (const b of bones) {
      const p = ss(clamp((t - (ACTS.出骨 + b.rank * CONFIG.appearDur)) / CONFIG.appearSpan));
      if (p <= 0.002) continue;
      ctx.globalAlpha = CONFIG.boneAlpha * p;
      ctx.drawImage(b.canvas, b.ox, b.oy - CONFIG.appearDrop * (1 - p));   // 从上方落定
    }
    ctx.globalAlpha = 1;
  };
  }


  if (V === '2d') {
    // ── 2D：SVG 原件整平（去掉它原本的倾角），白填充 + 单条描边 ──
    const s2 = (CONFIG.boneH * u) / SVG_LEG.height;
    const baseSvg = SVG_LEG.base;
    const paths = SVG_LEG.bones.map(p => ({ fill: p.fill, path: new Path2D(p.d) }));

    drawBone = () => {
      ctx.save();
      ctx.translate(G[0], G[1]); ctx.scale(s2, s2);
      ctx.rotate(SVG_LEG.tilt * DEG);
      ctx.translate(-baseSvg[0], -baseSvg[1]);
      ctx.strokeStyle = CONFIG.outline; ctx.lineWidth = 4.2 / s2; ctx.lineJoin = 'round';
      for (const p of paths) ctx.stroke(p.path);
      ctx.fillStyle = P.white;
      for (const p of paths) ctx.fill(p.path);
      ctx.restore();
    };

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
      const f = { sx, sy, depth: 0, back: false, kt: CONFIG.flowerK,
        rot: ((x - baseSvg[0]) / 14) * 0.30 + (r() - 0.5) * 0.10, fy: 1, nx: 0, ny: 0,
        o: q < 0.15 ? 0 : q < 0.45 ? 0.5 : 1,
        bend: Math.round((r() - 0.5) * 6) / 5,
        stem: [0.8, 0.9, 1.0][Math.floor(r() * 3)],
        tone: r() < 0.2 ? 1 : r() < 0.25 ? -1 : 0,
        ph: r() * TAU, tg: -99, td: Infinity, tv: Infinity };
      const sh = shape(f.o, f.bend, f.stem, f.tone);
      f.gx = sh.ground[0]; f.gy = sh.ground[1]; f.L = sh.L;
      flowers.push(f);
      const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(f);
    }
    flowers.sort((a, b) => a.sy - b.sy);
  } else if (V === '3d') {
    // ── 腿骨骨架（静态对照）──
    const parts = skeleton();
    const pts = sampleSkeleton({ minD: CONFIG.minD3d, seed: CONFIG.flowerSeed });
    const r = rngOf(CONFIG.flowerSeed + 1);
    for (const p of pts) {
      const [sx, sy, depth] = iso(p.X, p.Y, p.Z);
      const dX = p.nx * 0.85, dY = p.ny * 0.85 + 1.0, dZ = p.nz * 0.85;
      const dl = Math.hypot(dX, dY, dZ) || 1;
      const ux = dX / dl, uy = dY / dl, uz = dZ / dl;
      const dxs = (ux - uz) * Math.cos(Math.PI / 6) * u;
      const dys = ((ux + uz) * 0.5 - uy) * u;
      const sl = Math.hypot(dxs, dys) / u;
      const q = r();
      const f = { sx, sy, depth, back: depth < p.ax + p.az, kt: CONFIG.flowerK,
        rot: Math.atan2(dys, dxs) + Math.PI / 2, nx: 0, ny: 0,
        fy: lerp(0.62, 1, clamp((sl - 0.55) / 0.45)),
        o: q < 0.15 ? 0 : q < 0.45 ? 0.5 : 1,
        bend: Math.round((r() - 0.5) * 6) / 5,
        stem: [0.8, 0.9, 1.0][Math.floor(r() * 3)],
        tone: r() < 0.2 ? 1 : r() < 0.25 ? -1 : 0,
        ph: r() * TAU, tg: -99, td: Infinity, tv: Infinity };
      const sh = shape(f.o, f.bend, f.stem, f.tone);
      f.gx = sh.ground[0]; f.gy = sh.ground[1]; f.L = sh.L;
      flowers.push(f);
    }
    flowers.sort((a, b) => a.depth - b.depth);

    const drawn = parts.map(part => ({
      part, pr: part.pts.map(q => iso(q[0], q[1], q[2])),
      depth: part.pts.reduce((s2, q) => s2 + q[0] + q[2], 0) / part.pts.length,
    })).sort((a, b) => a.depth - b.depth);
    const K = 1.2247;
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
  } else {
    // ══ 胸廓（默认）：低多边形网格 + 动画 ══
    const groups = ribMesh();
    const ribs = groups.filter(g => g.name === 'rib' || g.name === 'cartilage');   // ← 只有肋骨（含肋软骨）长花
    bakeBones(groups);

    if (V === 'vine') {
      // ── 爬山虎：藤蔓从底部绕胸廓往上缠，最后长满 ──
      const vn = createVines({ groups, iso, u, lines: ribLines(), seed: CONFIG.flowerSeed + 11 });
      drawVine = (t, front) => vn.draw(ctx, t, front);
    } else {
      const pts = sampleMesh(ribs, { count: NF, minD: CONFIG.minD3d, seed: CONFIG.flowerSeed });

      // 世界里的高度范围 → 生长/脱落/消散都按「自下而上」扫
      let y0 = Infinity, y1 = -Infinity;
      for (const p of pts) { if (p.Y < y0) y0 = p.Y; if (p.Y > y1) y1 = p.Y; }
      const r = rngOf(CONFIG.flowerSeed + 1);

      for (const p of pts) {
        const [sx, sy, depth] = iso(p.X, p.Y, p.Z);
        const dX = p.nx * 0.85, dY = p.ny * 0.85 + 1.0, dZ = p.nz * 0.85;
        const dl = Math.hypot(dX, dY, dZ) || 1;
        const ux = dX / dl, uy = dY / dl, uz = dZ / dl;
        const dxs = (ux - uz) * Math.cos(Math.PI / 6) * u;
        const dys = ((ux + uz) * 0.5 - uy) * u;
        const sl = Math.hypot(dxs, dys) / u;
        const q = r(), ax = clamp((p.Y - y0) / Math.max(1e-3, y1 - y0));
        const f = {
          sx, sy, depth, ax, kt: CONFIG.flowerK,
          rot: Math.atan2(dys, dxs) + Math.PI / 2,
          fy: lerp(0.62, 1, clamp((sl - 0.55) / 0.45)),
          // 法线背向镜头 = 长在胸廓背面（会被骨挡住）
          back: (p.nx * CAM[0] + p.ny * CAM[1] + p.nz * CAM[2]) <= 0,
          o: q < 0.15 ? 0 : q < 0.45 ? 0.5 : 1,
          bend: Math.round((r() - 0.5) * 6) / 5,
          stem: [0.8, 0.9, 1.0][Math.floor(r() * 3)],
          tone: r() < 0.2 ? 1 : r() < 0.25 ? -1 : 0,
          ph: r() * TAU,
          tg: ACTS.生长 + 2.0 * ax + r() * 0.30,
          td: ACTS.脱落 + 1.0 * ax + r() * 0.18,
        };
        const sh = shape(f.o, f.bend, f.stem, f.tone);
        f.gx = sh.ground[0]; f.gy = sh.ground[1]; f.L = sh.L;
        // 屏幕上的生长方向（花的局部「上」）：旋转 rot 后的 (0,-1)
        f.nx = Math.sin(f.rot); f.ny = -Math.cos(f.rot);
        // 花头中心（局部 (0,-5)）→ 屏幕，花瓣从这里出发
        const dx2 = f.kt * (0 - f.gx), dy2 = f.kt * f.fy * (-5 - f.gy);
        const cc = Math.cos(f.rot), snn = Math.sin(f.rot);
        f.hx = f.sx + cc * dx2 - snn * dy2; f.hy = f.sy + snn * dx2 + cc * dy2;
        flowers.push(f);
      }
      flowers.sort((a, b) => a.depth - b.depth);

      const rv = rngOf(CONFIG.flowerSeed + 7);
      for (const f of flowers) f.tv = ACTS.消散 + 1.2 * f.ax + rv() * 0.25;

      // ── 花瓣：每朵花 petalsPer 片 + 消散时碎出的绿叶 ──
      const R2 = rngOf(CONFIG.flowerSeed + 21);
      const GREENS = [petalTones('#00CE70'), petalTones('#00B260')];
      for (const f of flowers) for (let j = 0; j < CONFIG.petalsPer + CONFIG.leafBits; j++) {
        const leaf = j >= CONFIG.petalsPer;
        petals.push({
          f, leaf, td: leaf ? f.tv + (j - CONFIG.petalsPer) * 0.06 : f.td + j * 0.025,
          sx: leaf ? (f.sx + f.hx) / 2 : f.hx, sy: leaf ? (f.sy + f.hy) / 2 : f.hy,
          v: 14 + R2() * 16,                       // 脱落后顺着法线飞出的距离
          spread: (R2() - 0.5) * 1.5,
          spin: (R2() - 0.5) * 5, flipF: 3 + R2() * 4, ph: R2() * TAU, a: 0.65 + R2() * 0.35,
          len: f.kt * (7.5 + R2() * 3) * (leaf ? 0.7 : 1), wob: (R2() - 0.5) * 1.2,
          tones: leaf ? GREENS[j % 2] : PETAL_BLUES[Math.floor(R2() * PETAL_BLUES.length)],
        });
      }
    }
  }
  console.log(`[leg-bloom] v=${V} flowers=${flowers.length} petals=${petals.length}`);

  // ── 画一朵花：生长（茎 → 叶 → 花苞 → 微开）· 脱落后只剩茎叶 · 回旋开始后消散 ──
  function drawTulip(c, f, t) {
    const e = t - f.tg;
    if (e <= 0) return;
    const oNow = Math.round(lerp(0, f.o, ss(clamp((e - 0.55) / 0.45))) * 20) / 20;
    const sh = shape(oNow, f.bend, f.stem, f.tone), L = f.L;
    const headA = 1 - ss(clamp((t - f.td) / 0.15));
    const gv = ss(clamp((t - f.tv) / 0.9)), greenA = 1 - gv;
    if (greenA <= 0.004 && headA <= 0.004) return;
    const ed = t - f.td, kick = ed > 0 && ed < 3 ? 7 * Math.exp(-ed * 3) * Math.sin(ed * 9) : 0;
    const sway = 1.2 * Math.sin(t * 1.4 + f.ph) * clamp(e - 0.9) + kick;
    const drift = 9 * f.kt * gv;
    c.save();
    c.translate(f.sx + f.nx * drift, f.sy + f.ny * drift);
    c.rotate(f.rot + sway * DEG);
    c.scale(f.kt * (1 - 0.25 * gv), f.kt * f.fy * (1 - 0.55 * gv));
    c.translate(-f.gx, -f.gy);
    const fill = (g, a = 1) => {
      for (const p of sh.groups[g] || []) {
        if (p.stroke) { c.globalAlpha = a * (p.opacity ?? 1); c.strokeStyle = p.stroke; c.lineWidth = p.width; c.lineCap = 'round'; c.stroke(p.path); }
        else { c.globalAlpha = a; c.fillStyle = p.fill; c.fill(p.path); }
      }
    };
    const scaled = (g, k2, ox, oy) => { if (k2 <= 0.01) return; c.save(); c.translate(ox, oy); c.scale(k2, k2); c.translate(-ox, -oy); fill(g, greenA); c.restore(); };
    const stemK = ss(clamp(e / 0.42));
    scaled('leafL', backOut(clamp((e - 0.2) / 0.36)), ...sh.leafL);
    c.save(); c.beginPath(); c.rect(-12, L * (1 - stemK) - 0.2, 24, L * stemK + 1); c.clip(); fill('stem', greenA); c.restore();
    scaled('leafR', backOut(clamp((e - 0.3) / 0.36)), ...sh.leafR);
    const headK = backOut(clamp((e - 0.36) / 0.36));
    if (headK > 0.01 && headA > 0.004) {
      c.save(); c.translate(0, L * (1 - stemK)); c.scale(headK, headK);
      for (const g of ['inner', 'back', 'sideL', 'sideR', 'front']) fill(g, headA);
      c.restore();
    }
    c.restore(); c.globalAlpha = 1;
  }

  // ── 一片花瓣：脱离后顺着法线飞出、边转边上飘，然后淡出（不再汇入花环）──
  function petalState(p, t) {
    const e = t - p.td; if (e <= 0) return null;
    const f = p.f, ca = Math.cos(p.spread), sa = Math.sin(p.spread);
    const dx = f.nx * ca - f.ny * sa, dy = f.nx * sa + f.ny * ca;
    const go = 1 - Math.exp(-e * 1.7);
    const life = p.leaf ? 1.55 : 1.40;
    const out = clamp((e - life * 0.30) / (life * 0.70));
    const x = p.sx + dx * p.v * go + p.wob * 7 * Math.sin(e * 1.4 + p.ph);
    const y = p.sy + dy * p.v * go - (p.leaf ? 2.2 : 3.4) * e - 1.5 * e * e;
    const alpha = p.a * ss(clamp(e / 0.10)) * (1 - ss(out));
    const size = p.len * (1 + 0.10 * clamp(e)) * (1 - 0.30 * ss(out));
    return {
      x, y, front: !f.back, alpha, size,
      ang: p.ph + p.spin * e,
      flip: Math.cos(e * p.flipF + p.ph),
    };
  }

  const off2 = document.createElement('canvas');
  off2.width = W; off2.height = H;
  const octx2 = off2.getContext('2d');

  function petalsLayer(t, front) {
    for (const p of petals) {
      const s = petalState(p, t); if (!s || s.front !== front) continue;
      drawPetal(ctx, s.x, s.y, s.size, s.ang, s.flip, p.tones, s.alpha);
    }
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });

    // 背面的藤 / 花瓣 / 花 → 骨 → 正面的花 / 花瓣 / 藤
    drawVine(t, false);
    petalsLayer(t, false);

    octx2.setTransform(1, 0, 0, 1, 0, 0); octx2.clearRect(0, 0, W, H);
    let hasBack = false;
    for (const f of flowers) if (f.back && t > f.tg) { drawTulip(octx2, f, t); hasBack = true; }
    if (hasBack) { ctx.globalAlpha = CONFIG.backAlpha; ctx.drawImage(off2, 0, 0); ctx.globalAlpha = 1; }

    drawBone(t);

    for (const f of flowers) if (!f.back) drawTulip(ctx, f, t);
    petalsLayer(t, true);
    drawVine(t, true);
    ctx.globalAlpha = 1;
  }
  return { render };
}

// 简单的确定性随机（避免依赖 core 的 rng 签名）
function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
