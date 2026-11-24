// 蝶破穹顶 —— 画面层（草稿 v2：平顶玻璃平台 + 多段冲刺 + 翅边飘落花瓣）
// 阶段：玻璃平台显形 → 蝴蝶两段提速再一次冲刺 → 撞击（白闪 + 裂纹）→ 整块玻璃崩成碎片落下 → 蝴蝶穿出飞走
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, TAU, DEG, rgba } from '../../core/math.js';
import { createIso } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { drawPetal } from '../../core/elements/petal.js';
import { CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';

const sm = x => ss(clamp(x));
const R2 = Math.SQRT1_2, K30 = Math.cos(Math.PI / 6), S30 = Math.sin(Math.PI / 6);

export const CONFIG = {
  pillScale: 0.95,
  wingspan: 0.4,
  el: 45,
  slab: { S: 29, cy: 0.30, n: 12, thick: 1.1 },   // 平顶玻璃平台：正方形薄板，S = 半边长（世界单位）
  hit: [0.30, 0.30],                               // 撞点（×S；X = Z 所以屏幕上落在正中）
  glass: { line: '#78A9FF', fill: '#A6C8FF', edge: '#D0E2FF' },
  base: 190, bumps: [[1.9, 0.55, 380], [3.5, 0.6, 460]],   // 底速 + 两段钟形提速
  flapHz: [2.2, 3.3, 2.7],
  wing: { mid: 30, amp: 28 },
  down: 0.6,
  shed: 520,
};

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const u = createIso(W, H).u, k = CONFIG.pillScale * u;
  const PILL_LEN = 2 * (CAPSULE.Lc / 2 + CAPSULE.r) * k;
  const B = loadButterfly({ seed: 17, spacing: 18, drifters: 90, hues: 'blue', mirror: true }), BF = bfPetals(B), list = BF.list;
  const s = (PILL_LEN * CONFIG.wingspan) / B.span, PETAL = 46 * s, el = CONFIG.el * DEG;
  const cx = W / 2, A = ACTS, END = A.结束;
  const S = CONFIG.slab.S * u, Yc = H * CONFIG.slab.cy, N = CONFIG.slab.n;
  const planeP = (x, z) => [cx + (x - z) * K30, Yc + (x + z) * S30];
  const HIT = planeP(CONFIG.hit[0] * S, CONFIG.hit[1] * S);
  const panels = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x0 = -S + (2 * S * i) / N, x1 = -S + (2 * S * (i + 1)) / N;
    const z0 = -S + (2 * S * j) / N, z1 = -S + (2 * S * (j + 1)) / N;
    const q = [planeP(x0, z0), planeP(x1, z0), planeP(x1, z1), planeP(x0, z1)];
    panels.push({ q, gx: (q[0][0] + q[2][0]) / 2, gy: (q[0][1] + q[2][1]) / 2 });
  }
  const outline = [planeP(-S, -S), planeP(S, -S), planeP(S, S), planeP(-S, S)];
  const RS = rng(41), shards = [];
  for (const p of panels) for (const tri of [[p.q[0], p.q[1], p.q[2]], [p.q[0], p.q[2], p.q[3]]]) {
    const gx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, gy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
    const dx = gx - HIT[0], dy = gy - HIT[1], dl = Math.hypot(dx, dy) || 1, sp = 70 + RS() * 260;
    shards.push({ gx, gy, pts: tri.map(([x, y]) => [x - gx, y - gy]), vx: (dx / dl) * sp + (RS() - 0.5) * 90,
      vy: (dy / dl) * sp - 40 - RS() * 120, spin: (RS() - 0.5) * 10, life: 2.1 + RS() * 1.9, sway: RS() * TAU });
  }
  const sparks = Array.from({ length: 80 }, () => ({ a: RS() * TAU, sp: 120 + RS() * 400, life: 0.6 + RS() * 0.9, size: 1.2 + RS() * 2 }));

  const TIM = A.撞击;
  const rawV = t => {
    if (t < 1.0) return 0;
    const base = CONFIG.base * sm((t - 1.0) / 0.9);
    const b = CONFIG.bumps.reduce((v, [c, w, a]) => v + a * Math.exp(-(((t - c) / w) ** 2)), base);
    return t < TIM ? b * (1 + 0.9 * sm((t - (TIM - 1.0)) / 0.8)) : 0;
  };
  const DT = 1 / 240, I = [0], Ph = [0];
  const hz = t => lerp(CONFIG.flapHz[0], CONFIG.flapHz[1], clamp(rawV(t) / 480));
  for (let t = 0; t < END + 0.5; t += DT) { I.push(I[I.length - 1] + rawV(t) * DT); Ph.push(Ph[Ph.length - 1] + TAU * hz(t) * DT); }
  const tab = (arr, t) => { const i = clamp(t / DT, 0, arr.length - 2), a = Math.floor(i); return lerp(arr[a], arr[a + 1], i - a); };
  const startY = H * 0.93, scale = (startY - HIT[1]) / tab(I, TIM);
  const yAt = t => {
    if (t <= TIM) return HIT[1] + (tab(I, TIM) - tab(I, t)) * scale;
    const dt = t - TIM, v = lerp(1150, 980, sm(dt / 1.2));
    return HIT[1] - (1150 * dt + (v - 1150) * dt * 0.5);
  };

  // ── 振翅（08 同款：抬得慢、压得快）；速度越快扇得越用力 ──
  const wave = p => { const x = ((p / TAU) % 1 + 1) % 1, d = CONFIG.down;
    return x < d ? lerp(-1, 1, sm(x / d)) : lerp(1, -1, sm((x - d) / (1 - d))); };
  const wobble = t => 1 + 0.06 * Math.sin(t * 1.8 + 0.5);
  const alphaAt = t => clamp(CONFIG.wing.mid + CONFIG.wing.amp * wobble(t) * wave(tab(Ph, t)) * (t < 1.4 ? 0.6 : 1), 2, 80) * DEG;
  const RIGHT = [R2, 0, -R2], FWD = [0, 1, 0], UP = [R2, 0, R2];
  const place = (it, t, out) => bfPlace(it, BF.rootF, { alpha: alphaAt(t), right: RIGHT, fwd: FWD, up: UP, s, el }, out);

  // ── 翅边飘落的花瓣：在翅膀边缘生成，之后留在画面里往下飘（蝴蝶冲得快 → 自然拖在身后）──
  const RP = rng(53), tmp = {}, shed = [];
  const edgeIdx = list.map((p, i) => i).filter(i => list[i].wing && (list[i].e < 0.45 || list[i].drift));
  for (let j = 0; j < CONFIG.shed; j++) {
    const ts = 1.0 + RP() * (END - 1.4), it = list[edgeIdx[Math.floor(RP() * edgeIdx.length)]];
    place(it, ts, tmp);
    shed.push({ ts, x0: cx + tmp.sx, y0: yAt(ts) + tmp.sy, vx: (tmp.sx > 0 ? 1 : -1) * (8 + RP() * 26) + (RP() - 0.5) * 10,
      life: 2.6 + RP() * 2.4, tones: it.tone, size: PETAL * (0.95 + RP() * 0.6), spin: (RP() - 0.5) * 5, ph: RP() * TAU,
      a: 0.45 + RP() * 0.4 });
  }

  // ── 绘制 ──
  function drawSlab(t) {
    const op = sm((t - A.显现) / 1.3) * (1 - sm((t - A.碎裂 + 0.04) / 0.1));
    if (op <= 0.003) return;
    const fresh = 0.55 + 0.45 * sm((t - A.显现) / 2.0);
    ctx.save();
    for (const p of panels) {
      const shade = 0.035 + 0.05 * sm((p.gy - Yc) / (S * S30) + 0.5);
      ctx.beginPath(); ctx.moveTo(...p.q[0]); for (let i = 1; i < 4; i++) ctx.lineTo(...p.q[i]); ctx.closePath();
      ctx.fillStyle = rgba(CONFIG.glass.fill, shade * op); ctx.fill();
    }
    ctx.save(); ctx.beginPath(); ctx.moveTo(...outline[0]); for (let i = 1; i < 4; i++) ctx.lineTo(...outline[i]); ctx.closePath(); ctx.clip();
    const g = ctx.createLinearGradient(cx - S * 1.1, Yc - S * 0.7, cx - S * 0.2, Yc + S * 0.5);
    g.addColorStop(0, rgba('#FFFFFF', 0)); g.addColorStop(0.45, rgba('#FFFFFF', 0.55 * op)); g.addColorStop(1, rgba('#FFFFFF', 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
    ctx.strokeStyle = rgba(CONFIG.glass.line, 0.32 * fresh * op); ctx.lineWidth = Math.max(0.5, 0.09 * u);
    ctx.beginPath();
    for (const p of panels) { ctx.moveTo(...p.q[0]); for (let i = 1; i < 4; i++) ctx.lineTo(...p.q[i]); ctx.closePath(); }
    ctx.stroke();
    const th = CONFIG.slab.thick * u;
    ctx.beginPath();
    ctx.moveTo(...outline[1]); ctx.lineTo(outline[1][0], outline[1][1] + th);
    ctx.lineTo(outline[2][0], outline[2][1] + th); ctx.lineTo(...outline[2]);
    ctx.moveTo(outline[2][0], outline[2][1] + th); ctx.lineTo(outline[3][0], outline[3][1] + th); ctx.lineTo(...outline[3]);
    ctx.strokeStyle = rgba(CONFIG.glass.line, 0.55 * op); ctx.lineWidth = Math.max(1, 0.18 * u); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(...outline[0]); for (let i = 1; i < 4; i++) ctx.lineTo(...outline[i]); ctx.closePath();
    ctx.strokeStyle = rgba('#4589FF', 0.55 * op); ctx.lineWidth = Math.max(1.1, 0.22 * u); ctx.stroke();
    ctx.restore();
  }

  function drawCracks(t) {
    const a = sm((t - A.撞击) / 0.1) * (1 - sm((t - A.碎裂) / 0.08));
    if (a <= 0.01) return;
    const RC = rng(5);
    ctx.save(); ctx.strokeStyle = rgba('#FFFFFF', 0.95 * a); ctx.lineWidth = Math.max(1, 0.26 * u);
    for (let i = 0; i < 10; i++) {
      const ang = RC() * TAU, len = S * (0.6 + RC() * 1.0); let x = HIT[0], y = HIT[1];
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let d = 1; d <= 5; d++) { const r = (d / 5) * len;
        x = HIT[0] + Math.cos(ang + (RC() - 0.5) * 0.6) * r; y = HIT[1] + Math.sin(ang + (RC() - 0.5) * 0.6) * r * 0.58; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawShards(t) {
    const age = t - A.碎裂; if (age <= 0 || age > 4.4) return;
    ctx.save();
    for (const sh of shards) {
      const a = age / sh.life; if (a >= 1) continue;
      const al = 1 - sm(a);
      const x = sh.gx + sh.vx * age + Math.sin(age * 2.2 + sh.sway) * 8 * age;
      const y = sh.gy + sh.vy * age + 430 * age * age;
      ctx.save(); ctx.translate(x, y); ctx.rotate(sh.spin * age);
      ctx.beginPath(); ctx.moveTo(...sh.pts[0]); for (let i = 1; i < sh.pts.length; i++) ctx.lineTo(...sh.pts[i]); ctx.closePath();
      ctx.fillStyle = rgba(CONFIG.glass.fill, 0.30 * al); ctx.fill();
      ctx.strokeStyle = rgba(CONFIG.glass.edge, 0.75 * al); ctx.lineWidth = 0.9; ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawSparks(t) {
    const age = t - A.碎裂; if (age < 0 || age > 1.4) return;
    ctx.save(); ctx.fillStyle = '#FFFFFF';
    for (const sp of sparks) { const a = 1 - age / sp.life; if (a <= 0) continue; ctx.globalAlpha = a * 0.9;
      ctx.beginPath(); ctx.arc(HIT[0] + Math.cos(sp.a) * sp.sp * age * (1 - age * 0.3), HIT[1] + Math.sin(sp.a) * sp.sp * age + 320 * age * age, sp.size, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  function drawFlash(t) {
    const a = t < A.碎裂 ? sm((t - A.撞击) / 0.09) : 1 - sm((t - A.碎裂) / 0.26);
    if (a <= 0.01) return;
    const g = ctx.createRadialGradient(HIT[0], HIT[1], 0, HIT[0], HIT[1], S * 0.95);
    g.addColorStop(0, rgba('#FFFFFF', 0.95 * a)); g.addColorStop(0.3, rgba('#D0E2FF', 0.5 * a)); g.addColorStop(1, rgba('#D0E2FF', 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(HIT[0], HIT[1], S * 0.95, 0, TAU); ctx.fill();
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawSlab(t);
    drawCracks(t);
    const cy = yAt(t);
    const items = list.map(it => { const q = place(it, t, {}); return { it, q }; }).sort((a, b) => a.q.depth - b.q.depth);
    for (const { it, q } of items) drawPetal(ctx, cx + q.sx, cy + q.sy, PETAL * it.size, q.ang, q.flip, it.tone, it.alpha);
    for (const d of shed) {
      const age = t - d.ts; if (age <= 0 || age >= d.life) continue;
      const m = (1 - Math.exp(-age * 1.5)) / 1.5;
      drawPetal(ctx, d.x0 + d.vx * m + Math.sin(age * 3 + d.ph) * 3, d.y0 + 46 * age + 26 * age * age,
        d.size, d.spin * age + d.ph, Math.cos(age * 4 + d.ph), d.tones, d.a * Math.pow(1 - age / d.life, 1.2) * sm(age / 0.15));
    }
    drawShards(t);
    drawSparks(t);
    drawFlash(t);
    ctx.globalAlpha = 1;
  }
  return { render };
}
