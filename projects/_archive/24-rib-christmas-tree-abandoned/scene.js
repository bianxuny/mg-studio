// 肋骨圣诞树 —— 画面层
// 12 层肋骨按锥形堆成树，脊柱当树干；藤蔓缠上去当花环，挂红金球，树顶点一颗星。
// 只做 Canvas 2D 平涂：白底 + 中性深灰描边 + 极浅的三档灰（按面的朝向分），无光照。
import { ACTS } from './timeline.js';
import { clamp, lerp, ss, backOut, rng, TAU, DEG } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { createVines } from '../../core/elements/vine.js';
import { xmasMesh } from './xmas.js';

export const CONFIG = {
  outline: '#4A4F55',
  appearDur: 1.45,
  appearSpan: 0.28,
  appearDrop: 14,
  vineSeed: 2407,
  // ── 装饰球 ──
  ballGap: 64,          // 沿藤每多少像素挂一颗
  ballR: [0.62, 1.02],  // 半径（× 世界单位的像素尺度）
  ballFrom: 4.20,
  ballSpan: 1.30,
  // ── 树顶的星 ──
  starAt: 5.50,
  starR: 3.4,
};

const CAM = [0.577, 0.577, 0.577];
const TONE = ['#FFFFFF', '#EDF1F5', '#D3DCE5'];

const RED = { fill: '#DA1E28', line: '#7C0E14' };
const GOLD = { fill: '#F2C230', line: '#8A5A00' };
const SILVER = { fill: '#E8EDF2', line: '#8A949E' };
const BALLS = [RED, RED, GOLD, GOLD, SILVER];

function starPath(r) {
  const p = new Path2D();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rr = i % 2 ? r * 0.44 : r;
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    i ? p.lineTo(x, y) : p.moveTo(x, y);
  }
  p.closePath();
  return p;
}

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u, OX, OY } = createIso(W, H, { originX: 0.5, originY: 0.68 });

  const { groups, lines, star } = xmasMesh();

  // ══ 骨：每块单独烘一张小位图（出骨时能按高度一块块出现）══
  const bones = [];
  {
    const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

    const drawn = groups.map(g => {
      let gx = 0, gy = 0, gz = 0, n = 0;
      for (const [A, B, C] of g.tris) { gx += A[0] + B[0] + C[0]; gy += A[1] + B[1] + C[1]; gz += A[2] + B[2] + C[2]; n += 3; }
      gx /= n; gy /= n; gz /= n;

      const faces = [];
      let dsum = 0, ybot = Infinity;
      for (const [A, B, C] of g.tris) {
        const pa = iso(A[0], A[1], A[2]), pb = iso(B[0], B[1], B[2]), pc = iso(C[0], C[1], C[2]);
        let nn = nrm(crs(sub(B, A), sub(C, A)));
        const cx = (A[0] + B[0] + C[0]) / 3, cy = (A[1] + B[1] + C[1]) / 3, cz = (A[2] + B[2] + C[2]) / 3;
        if (nn[0] * (cx - gx) + nn[1] * (cy - gy) + nn[2] * (cz - gz) < 0) nn = [-nn[0], -nn[1], -nn[2]];
        const k = nn[0] * CAM[0] + nn[1] * CAM[1] + nn[2] * CAM[2];
        dsum += (pa[2] + pb[2] + pc[2]) / 3;
        ybot = Math.min(ybot, A[1], B[1], C[1]);
        if (k <= 0.02) continue;
        faces.push({ p: [pa, pb, pc], tone: nn[1] > 0.70 ? 0 : nn[1] > 0.10 ? 1 : 2 });
      }
      return { faces, depth: dsum / Math.max(1, g.tris.length), ybot };
    }).filter(g => g.faces.length).sort((a, b) => a.depth - b.depth);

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
      bones.push({ canvas: cv, ox: x0, oy: y0, ybot: g.ybot });
    }

    // 从下往上一层一层长出来
    let lo = Infinity, hi = -Infinity;
    for (const b of bones) { if (b.ybot < lo) lo = b.ybot; if (b.ybot > hi) hi = b.ybot; }
    for (const b of bones) b.rank = (b.ybot - lo) / Math.max(1e-6, hi - lo);
  }

  // ══ 藤 ══
  const vn = createVines({
    groups, iso, u, lines, seed: CONFIG.vineSeed,
    conf: {
      big: 3, bigPitch: [12.5, 16.5], bigPad: 1.35, bigW: 0.52, bigLeaf: 1.7, bigGap: 54,
      bigStem: ['#8A5A00', '#E8B33A'], bigTone: [{ fill: '#E8B33A', line: '#8A5A00' }],
      mid: 7, midR: [2.9, 4.4], midPitch: [8, 12], midDrift: [2.4, 5.0], midSeg: [0.4, 0.8],
      midW: 0.42, midLeaf: 1.62, midGap: 27,
      smallMax: 1, smallR: [1.7, 2.6], smallPitch: [4, 8], smallSeg: [0.18, 0.34],
      smallW: 0.34, smallLeaf: 1.42, smallGap: 24,
      drop: 6, dropLen: [3.2, 7.2], dropW: 0.34, dropLeaf: 1.5, dropGap: 18,
      cartChance: 0,
      fill: 150, fillGap: 9.5,
      t0: ACTS.藤,
    },
  });
  const drawVine = (t, front) => vn.draw(ctx, t, front);

  // ══ 装饰球：沿藤等距挂 ══
  const balls = [];
  {
    const R = rng(CONFIG.vineSeed + 41);
    for (const v of vn.list) {
      const step = CONFIG.ballGap * (0.7 + R() * 0.6);
      let next = step * (0.4 + R() * 0.6);
      for (let k = 1; k < v.pts.length; k++) {
        if (v.cum[k] < next) continue;
        next += step * (0.7 + R() * 0.6);
        const a = v.pts[k - 1], b = v.pts[k];
        const f = Math.max(0, (next - step - v.cum[k - 1]) / Math.max(1e-6, v.cum[k] - v.cum[k - 1]));
        const x = lerp(a.x, b.x, clamp(f)), y = lerp(a.y, b.y, clamp(f));
        const hk = clamp((v.y - 5) / 40);                     // 下密上疏
        balls.push({
          x, y, back: a.back && b.back,
          r: u * lerp(CONFIG.ballR[0], CONFIG.ballR[1], R()),
          tone: BALLS[Math.floor(R() * BALLS.length)],
          t: CONFIG.ballFrom + CONFIG.ballSpan * (1 - hk) * 0.8 + R() * 0.5,
          ph: R() * TAU,
        });
      }
    }
    balls.sort((a, b) => a.t - b.t);
  }

  // ══ 树顶的星 ══
  const sp = iso(star[0], star[1], star[2]);
  const STAR = starPath(CONFIG.starR * u);
  const STAR_GLOW = starPath(CONFIG.starR * u * 1.75);

  function drawStar(t) {
    const e = t - CONFIG.starAt;
    if (e <= 0) return;
    const k = backOut(clamp(e / 0.55));
    const pulse = 1 + 0.055 * Math.sin((t - CONFIG.starAt) * 2.6);
    ctx.save();
    ctx.translate(sp[0], sp[1]);
    ctx.scale(k * pulse, k * pulse);
    ctx.globalAlpha = 0.22 * (1 - clamp((e - 0.4) / 1.6)) + 0.10;
    ctx.fillStyle = GOLD.fill; ctx.fill(STAR_GLOW);
    ctx.globalAlpha = 1;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = GOLD.line; ctx.lineWidth = 2.2; ctx.stroke(STAR);
    ctx.fillStyle = GOLD.fill; ctx.fill(STAR);
    // 内圈高光
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#FFE9A0';
    ctx.beginPath(); ctx.arc(-CONFIG.starR * u * 0.18, -CONFIG.starR * u * 0.22, CONFIG.starR * u * 0.30, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawBalls(t, front) {
    for (const b of balls) {
      const e = t - b.t;
      if (e <= 0 || b.back === front) continue;
      const k = backOut(clamp(e / 0.34));
      const r = b.r * k;
      if (r < 0.3) continue;
      const wob = 1 + 0.06 * Math.sin(t * 2.2 + b.ph);
      ctx.beginPath(); ctx.arc(b.x, b.y, r * wob, 0, TAU);
      ctx.fillStyle = b.tone.fill; ctx.fill();
      ctx.lineWidth = Math.max(1, r * 0.22); ctx.strokeStyle = b.tone.line; ctx.stroke();
      // 高光（平涂：一个偏左上的浅色小圆）
      ctx.beginPath(); ctx.arc(b.x - r * 0.34, b.y - r * 0.36, r * 0.34, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
    }
  }

  function drawBone(t) {
    for (const b of bones) {
      const p = ss(clamp((t - (ACTS.出骨 + b.rank * CONFIG.appearDur)) / CONFIG.appearSpan));
      if (p <= 0.002) continue;
      ctx.globalAlpha = p;
      ctx.drawImage(b.canvas, b.ox, b.oy + CONFIG.appearDrop * (1 - p));
    }
    ctx.globalAlpha = 1;
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });

    drawVine(t, false);
    drawBalls(t, false);
    drawBone(t);
    drawBalls(t, true);
    drawVine(t, true);
    drawStar(t);
    ctx.globalAlpha = 1;
  }

  console.log(`[xmas] bones=${bones.length} vines=${vn.stats.vines} balls=${balls.length}`);
  window.__xmasStats = { bones: bones.length, vines: vn.stats.vines, leaves: vn.stats.leaves, balls: balls.length };
  return { render };
}
