// ════════════════════════════════════════════════════════════════
//  癌症 · 14s · 固定等距机位
//  一朵花从「长到够用就停」变成「永远停不下来」——癌细胞只破坏这一条规则。
//  1–4 幕微观：细胞按 1→2→4→8 分裂，然后停住；有一朵无视停止信号。
//  5 幕转场：细胞升空、脑在它们的位置上成形。
//  6–8 幕宏观：肿瘤在脑内长大、伸出触须、一直不停止分裂。
// ════════════════════════════════════════════════════════════════
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, TAU } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { drawPetal, petalTones } from '../../core/elements/petal.js';
import { loadGLB } from '../../core/mesh/glb.js';
import { bakeParts } from '../../core/mesh/bake.js';

const sm = (x) => ss(clamp(x));

// 两套世界尺度：细胞是微观，脑是宏观
const CELL_K = 3.2;
const BRAIN_K = 1.9;
const BRAIN_Y = 18;        // 脑中心的高度（脑局部坐标）

export const CONFIG = {
  cellR: 3.0,              // 细胞半径（细胞单位）
  stemH: 6.4,
  growDur: 0.85,
  brainAlpha: 0.55,        // 后绘制的脑（在肿瘤后面）
  brainVeil: 0.34,         // 前绘制的一层，让肿瘤看起来埋在组织里
  tumorR: 5.8,             // 肿瘤半径（脑局部坐标）
  tumorAt: [3.5, 0.0, -1.5],
  tendrils: 16,
  endBrainAlpha: 0.10,
};

// [x, z, 出生时刻] —— 1 → 2 → 4 → 8，然后停
const CELLS = [
  [0, 0, 0.30],
  [-9.5, 0, 2.20],
  [9.5, 0, 3.00], [0, -9.5, 3.00],
  [-9.5, -9.5, 3.80], [9.5, -9.5, 3.80], [-14.5, 6, 3.80], [14.5, 6, 3.80],
];
const RED = 2;                         // 越界的那一朵
const RUNAWAY = [20.0, 0, 5.75];       // 它挤出来的那一朵

const GREEN = petalTones('#00CE70');
const GREEN2 = petalTones('#00A85C');
const RED_T = petalTones('#DA1E28');

// ── 实时投影的小网格：肿瘤要长大，不能预烘 ──
const CAM = [0.5773502692, 0.5773502692, 0.5773502692];

function makeBlob(seed) {
  const LAT = 22, LON = 30;
  const pos = [], idx = [];
  for (let j = 0; j <= LAT; j++) {
    const th = (j / LAT) * Math.PI;
    for (let i = 0; i <= LON; i++) {
      const ph = (i / LON) * TAU;
      const rr = 1
        + 0.15 * Math.sin(th * 4.0 + ph * 3.0 + 0.7)
        + 0.10 * Math.sin(ph * 6.0 + 1.9)
        + 0.06 * Math.sin(th * 9.0 + ph * 2.0);
      pos.push(Math.sin(th) * Math.cos(ph) * rr, Math.cos(th) * rr * 0.94, Math.sin(th) * Math.sin(ph) * rr);
    }
  }
  for (let j = 0; j < LAT; j++) {
    for (let i = 0; i < LON; i++) {
      const a = j * (LON + 1) + i, b = a + 1, c = a + LON + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

// 和 core/mesh/bake.js 完全相同的规则：法线朝外、背面剔除、按 up 分量分三档
function drawBlob(ctx, mesh, isoP, ox, oy, oz, scale, tone, outline, alpha) {
  const { pos, idx } = mesh;
  const nv = pos.length / 3;
  const px = new Float32Array(nv), py = new Float32Array(nv);
  for (let i = 0; i < nv; i++) {
    const q = isoP(ox + pos[i * 3] * scale, oy + pos[i * 3 + 1] * scale, oz + pos[i * 3 + 2] * scale);
    px[i] = q[0]; py[i] = q[1];
  }
  const faces = [];
  for (let f = 0; f < idx.length; f += 3) {
    const a = idx[f], b = idx[f + 1], c = idx[f + 2];
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
    const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az;
    const vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const L = Math.hypot(nx, ny, nz);
    if (L < 1e-9) continue;
    nx /= L; ny /= L; nz /= L;
    const mx = (ax + pos[b * 3] + pos[c * 3]) / 3;
    const my = (ay + pos[b * 3 + 1] + pos[c * 3 + 1]) / 3;
    const mz = (az + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3;
    if (nx * mx + ny * my + nz * mz < 0) { nx = -nx; ny = -ny; nz = -nz; }   // 球心在原点
    if (nx * CAM[0] + ny * CAM[1] + nz * CAM[2] <= 0.02) continue;
    faces.push({ a, b, c, t: ny > 0.70 ? 0 : ny > 0.10 ? 1 : 2, z: mx * CAM[0] + my * CAM[1] + mz * CAM[2] });
  }
  faces.sort((p, q) => p.z - q.z);
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.0;
  ctx.strokeStyle = outline;
  for (const f of faces) {
    ctx.beginPath();
    ctx.moveTo(px[f.a], py[f.a]);
    ctx.lineTo(px[f.b], py[f.b]);
    ctx.lineTo(px[f.c], py[f.c]);
    ctx.closePath();
    ctx.fillStyle = tone[f.t];
    ctx.fill();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawFlower(ctx, cx, cy, r, tones, alpha) {
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.3;
    drawPetal(ctx, cx + Math.cos(a) * r * 0.42, cy + Math.sin(a) * r * 0.42, r * 1.05, a + Math.PI / 2, 1, tones, alpha);
  }
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.34, 0, TAU);
  ctx.fillStyle = P.white;
  ctx.fill();
  ctx.globalAlpha = 1;
}

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originY: 0.66 });

  const isoC = (X, Y, Z) => iso(X * CELL_K, Y * CELL_K, Z * CELL_K);
  const isoB = (X, Y, Z) => iso(X * BRAIN_K, (Y + BRAIN_Y) * BRAIN_K, Z * BRAIN_K);
  const uC = u * CELL_K, uB = u * BRAIN_K;

  // ── 脑：离线 glb → 烘成位图，之后每帧只是两次 drawImage ──
  const brainMesh = await loadGLB(new URL('./assets/brain.glb', import.meta.url).href);
  const brain = bakeParts(brainMesh, {
    iso: isoB,
    tone: ['#F4F8FF', '#C9DBF2', '#9FBBDF'],
    outline: '#7B96BC',
    kind: 'brain',
    lip: 1.5,
  })[0];

  const blob = makeBlob(7);
  const rnd = rng(31);

  // 触须：从瘤体表面沿脑表面向外
  const TEND = [];
  for (let i = 0; i < CONFIG.tendrils; i++) {
    const a = (i / CONFIG.tendrils) * TAU + 0.25;
    const el = 0.22 + rnd() * 0.9;
    TEND.push({
      x: Math.cos(a) * Math.cos(el),
      y: Math.sin(el) * 0.8,
      z: Math.sin(a) * Math.cos(el),
      l: 0.62 + rnd() * 0.55,
      w: 0.9 + rnd() * 0.7,
      d: rnd() * 0.35,
    });
  }

  return {
    render(t) {
      ctx.clearRect(0, 0, W, H);

      const gridA = 1 - sm((t - ACTS.转场) / 0.8);
      if (gridA > 0.01) {
        ctx.globalAlpha = gridA;
        drawIsoGrid(ctx, iso, u, { color: P.grid, alpha: 0.95 });
        ctx.globalAlpha = 1;
      }

      // ── 微观：细胞 ──
      const fade = 1 - sm((t - ACTS.转场) / 1.6);
      if (fade > 0.01) {
        const items = [];
        const add = (x, z, born, red) => {
          const p = clamp((t - born) / CONFIG.growDur);
          if (p <= 0) return;
          const [, gy] = isoC(x, 0, z);
          items.push({ x, z, p, red, d: gy });
        };
        for (let i = 0; i < CELLS.length; i++) add(CELLS[i][0], CELLS[i][1], CELLS[i][2], i === RED);
        add(RUNAWAY[0], RUNAWAY[1], RUNAWAY[2], true);
        items.sort((a, b) => a.d - b.d);

        // 停止信号：从外向内推的虚线环 —— 越界那一朵无视它
        const w0 = ACTS.越界 + 0.15, w1 = ACTS.越界 + 1.05;
        if (t > w0 && t < w1 + 0.35) {
          const rr = lerp(34, 15, sm(clamp((t - w0) / (w1 - w0))));
          ctx.globalAlpha = (1 - sm((t - w1) / 0.35)) * 0.9;
          ctx.strokeStyle = P.blueSeries;
          ctx.lineWidth = Math.max(1, 0.26 * uC);
          ctx.setLineDash([0.7 * uC, 0.85 * uC]);
          const [ox, oy] = isoC(0, 0, 0);
          ctx.beginPath();
          ctx.ellipse(ox, oy, rr * uC * Math.SQRT2, rr * uC * Math.SQRT2 * 0.577, 0, 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;
        }

        // 转场：细胞朝脑心收拢、缩小到消失 —— 微观直接变成宏观，不换场
        const conv = sm((t - ACTS.转场) / 1.35);
        const [bx, by] = isoB(0, 0, 0);
        for (const it of items) {
          const e = 1 - Math.pow(1 - it.p, 3);
          const h = CONFIG.stemH * e;
          const [gx, gy] = isoC(it.x, 0, it.z);
          const [fx0, fy0] = isoC(it.x, h, it.z);
          const fx = lerp(fx0, bx, conv);
          const fy = lerp(fy0, by, conv);
          const a = fade * (1 - conv);

          ctx.globalAlpha = a * 0.9;
          ctx.strokeStyle = P.greenDeep;
          ctx.lineWidth = Math.max(1, 0.2 * uC * e);
          ctx.beginPath();
          ctx.moveTo(lerp(gx, bx, conv), lerp(gy, by, conv));
          ctx.lineTo(fx, fy);
          ctx.stroke();

          const tones = it.red ? RED_T : (it.p > 0.98 ? GREEN : GREEN2);
          drawFlower(ctx, fx, fy, CONFIG.cellR * uC * (0.55 + 0.45 * e) * (1 - conv * 0.85), tones, a);
          ctx.globalAlpha = 1;
        }
      }

      // ── 转场之后：脑 + 肿瘤 ──
      const bt = sm((t - ACTS.转场) / 1.8);
      if (bt <= 0.001 || !brain) return;

      const s = lerp(0.32, 1, bt);
      const yOff = lerp(-16, 0, bt);

      const drawBrain = (alpha) => {
        if (alpha <= 0.004) return;
        ctx.save();
        ctx.translate(0, -yOff * uB);
        ctx.translate(brain.cx, brain.cy);
        ctx.scale(s, s);
        ctx.translate(-brain.cx, -brain.cy);
        ctx.globalAlpha = alpha;
        ctx.drawImage(brain.canvas, brain.ox, brain.oy);
        ctx.globalAlpha = 1;
        ctx.restore();
      };

      let backA = CONFIG.brainAlpha * bt;
      let veilA = CONFIG.brainVeil * bt;
      if (t > ACTS.收) {
        const k = sm((t - ACTS.收) / 0.55);
        backA = lerp(backA, CONFIG.endBrainAlpha, k);
        veilA = lerp(veilA, 0.02, k);
      }

      drawBrain(backA);          // 脑的后层

      const gt = clamp((t - ACTS.生长) / (ACTS.侵润 - ACTS.生长));
      if (gt > 0) {
        const e = 1 - Math.pow(1 - gt, 3);
        const [tx, ty, tz] = CONFIG.tumorAt;
        const r = CONFIG.tumorR * e;
        const pulse = 1 + 0.05 * Math.sin(t * 5.2);

        // 侵润：触须
        const it = clamp((t - ACTS.侵润) / (ACTS.收 - ACTS.侵润));
        if (it > 0) {
          // 触须：末端受脑的椭球约束，保证不戳出轮廓；宽度从根到尖递减
          const BR = [16.5, 14.0, 19.5];
          ctx.lineCap = 'round';
          ctx.strokeStyle = P.red;
          for (const d of TEND) {
            const k = clamp((it - d.d) / (1 - d.d));
            if (k <= 0) continue;
            const ke = 1 - Math.pow(1 - k, 2.2);
            const den = Math.hypot(d.x / BR[0], d.y / BR[1], d.z / BR[2]) || 1;
            const len = Math.min(CONFIG.tumorR * 2.6 * d.l, 0.90 / den) * ke;
            for (let seg = 0; seg < 3; seg++) {
              const a0 = seg / 3, a1 = (seg + 1) / 3;
              const [sx0, sy0] = isoB(tx + d.x * len * a0, ty + d.y * len * a0, tz + d.z * len * a0);
              const [sx1, sy1] = isoB(tx + d.x * len * a1, ty + d.y * len * a1, tz + d.z * len * a1);
              ctx.globalAlpha = 0.9 * ke * bt * (1 - seg * 0.20);
              ctx.lineWidth = Math.max(1, d.w * 0.36 * uB * (1 - a0) * ke);
              ctx.beginPath();
              ctx.moveTo(sx0, sy0);
              ctx.lineTo(sx1, sy1);
              ctx.stroke();
            }
            ctx.globalAlpha = 1;
          }
        }

        drawBlob(ctx, blob, isoB, tx, ty, tz, r * pulse,
          ['#FF6B72', '#E23A45', '#B0222C'], 'rgba(110,20,30,0.16)', 1);

        // 收尾：它又裂出一个 —— 没有停
        if (t > ACTS.收 + 0.26) {
          const k = clamp((t - ACTS.收 - 0.26) / 0.44);
          const ke = 1 - Math.pow(1 - k, 3);
          drawBlob(ctx, blob, isoB, tx + 7.6 * ke, ty - 3.0, tz - 4.6, r * 0.46 * ke,
            ['#FF6B72', '#E23A45', '#B0222C'], 'rgba(110,20,30,0.16)', 1);
        }
      }

      drawBrain(veilA);          // 脑的前层：把肿瘤压在组织里
    },
  };
}
