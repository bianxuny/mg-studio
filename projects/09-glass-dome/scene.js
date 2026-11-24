// 蝶破穹顶 —— 画面层（草稿 v1：先确认画面与关键帧）
// 阶段：穹顶显形 → 蝴蝶向上冲刺 → 撞点裂纹 + 白闪 → 整穹顶崩成玻璃片 → 蝴蝶穿出、玻璃落下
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
  dome: { R: 32, cy: 0.355, th: 26, ph: 6 },     // 半径（世界单位）/ 底环中心高度（占画面）/ 经纬细分
  hit: { th: 45, ph: 30 },                        // 撞点球面坐标（度）
  glass: { line: '#78A9FF', fill: '#A6C8FF', edge: '#D0E2FF' },
  flapHz: [2.2, 3.4, 2.6],
  wing: { mid: 30, amp: 28 },
  down: 0.6,
  bob: 2.0,
};

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const u = createIso(W, H).u, k = CONFIG.pillScale * u;
  const PILL_LEN = 2 * (CAPSULE.Lc / 2 + CAPSULE.r) * k;
  const B = loadButterfly({ seed: 17, spacing: 18, drifters: 90, hues: 'blue', mirror: true }), BF = bfPetals(B), list = BF.list;
  const s = (PILL_LEN * CONFIG.wingspan) / B.span, PETAL = 46 * s, el = CONFIG.el * DEG;
  const cx = W / 2, A = ACTS, END = A.结束;

  // ── 穹顶几何（等距半球）──
  const R = CONFIG.dome.R * u, Y0 = H * CONFIG.dome.cy;
  const domeP = (th, ph) => { const cp = Math.cos(ph), sp = Math.sin(ph);
    const X = R * cp * Math.cos(th), Z = R * cp * Math.sin(th), Y = R * sp;
    return [cx + (X - Z) * K30, Y0 + (X + Z) * S30 - Y]; };
  const HIT = domeP(CONFIG.hit.th * DEG, CONFIG.hit.ph * DEG);       // 撞点屏幕坐标

  const NT = CONFIG.dome.th, NP = CONFIG.dome.ph, panels = [];
  for (let i = 0; i < NT; i++) for (let j = 0; j < NP; j++) {
    const t0 = (i / NT) * TAU, t1 = ((i + 1) / NT) * TAU, p0 = (j / NP) * Math.PI / 2, p1 = ((j + 1) / NP) * Math.PI / 2;
    const q = [domeP(t0, p0), domeP(t1, p0), domeP(t1, p1), domeP(t0, p1)];
    const gx = (q[0][0] + q[2][0]) / 2, gy = (q[0][1] + q[2][1]) / 2;
    panels.push({ q, gx, gy, depth: (q[0][1] + q[2][1]) / 2 - Y0 });   // depth：越大越靠前（下方）
  }

  // ── 玻璃碎片：每块面板崩开后成为一个碎片，向外飞散 + 重力下落 + 自转 ──
  const RS = rng(41), shards = [];
  for (const p of panels) for (const tri of [[p.q[0], p.q[1], p.q[2]], [p.q[0], p.q[2], p.q[3]]]) {
    const gx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, gy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
    const dx = gx - HIT[0], dy = gy - HIT[1], dl = Math.hypot(dx, dy) || 1, sp = 80 + RS() * 300;
    shards.push({ gx, gy, pts: tri.map(([x, y]) => [x - gx, y - gy]), vx: (dx / dl) * sp + (RS() - 0.5) * 100,
      vy: (dy / dl) * sp - 30 - RS() * 150, spin: (RS() - 0.5) * 11, life: 2.0 + RS() * 1.8, sway: RS() * TAU, hi: RS() });
  }
  // 撞击飞溅的细碎玻璃 / 闪光点
  const sparks = Array.from({ length: 90 }, () => { const a = RS() * TAU, sp = 120 + RS() * 420;
    return { a, sp, life: 0.6 + RS() * 0.9, size: 1.2 + RS() * 2.2 }; });

  // ── 速度 / 位置（表驱动）：悬停 → 加速冲刺 → 撞穿后更快 → 飞走 ──
  const V = t => {
    if (t < 2.2) return 0;
    if (t < 3.7) return 620 * sm((t - 2.2) / 1.5);
    if (t < A.碎裂) return 620;
    if (t < 4.35) return lerp(620, 1080, sm((t - A.碎裂) / 0.4));
    if (t < 5.2) return 1080;
    return lerp(1080, 820, sm((t - 5.2) / 1.4));
  };
  const DT = 1 / 240, Yy = [0], Ph = [0];
  const hz = t => (t < A.撞击 ? CONFIG.flapHz[0] : lerp(CONFIG.flapHz[1], CONFIG.flapHz[2], sm((t - 5.0) / 1.6)));
  for (let t = 0; t < END + 0.4; t += DT) { Yy.push(Yy[Yy.length - 1] + V(t) * DT); Ph.push(Ph[Ph.length - 1] + TAU * hz(t) * DT); }
  const tab = (arr, t) => { const i = clamp(t / DT, 0, arr.length - 2), a = Math.floor(i); return lerp(arr[a], arr[a + 1], i - a); };
  const flyY = t => HIT[1] - (tab(Yy, t) - tab(Yy, A.碎裂));        // 向上 = 屏幕 y 减小
  const bobAt = t => (t < 2.2 ? CONFIG.bob * u * Math.sin(t * 3.1) : 0);
  const yAt = t => flyY(t) + bobAt(t);

  // ── 振翅（同 08：抬得慢、压得快）──
  const wave = p => { const x = ((p / TAU) % 1 + 1) % 1, d = CONFIG.down;
    return x < d ? lerp(-1, 1, sm(x / d)) : lerp(1, -1, sm((x - d) / (1 - d))); };
  const alphaAt = t => clamp(CONFIG.wing.mid + CONFIG.wing.amp * Math.sin(tab(Ph, t)) * (t < 2.2 ? 0.55 : 1), 2, 80) * DEG;
  const RIGHT = [R2, 0, -R2], FWD = [0, 1, 0], UP = [R2, 0, R2];
  const place = (it, t, out) => bfPlace(it, BF.rootF, { alpha: alphaAt(t), right: RIGHT, fwd: FWD, up: UP, s, el }, out);

  // ── 画面 ──
  function drawDome(t) {
    const op = sm((t - A.显现) / 1.4) * (1 - sm((t - A.碎裂 + 0.05) / 0.12));
    if (op <= 0.002) return;
    const flick = 0.55 + 0.45 * sm((t - A.显现) / 2.4);     // 刚显形时线条更暗
    ctx.save();
    // 玻璃面（很淡的分面填充）
    for (const p of panels) {
      ctx.beginPath(); ctx.moveTo(...p.q[0]); for (let i = 1; i < 4; i++) ctx.lineTo(...p.q[i]); ctx.closePath();
      ctx.fillStyle = rgba(CONFIG.glass.fill, (0.05 + 0.06 * sm((p.gy - Y0) / R)) * op);
      ctx.fill();
    }
    // 经线
    ctx.strokeStyle = rgba(CONFIG.glass.line, 0.42 * flick * op); ctx.lineWidth = Math.max(0.6, 0.11 * u);
    for (let i = 0; i < NT; i += 2) {
      ctx.beginPath();
      for (let j = 0; j <= NP * 2; j++) { const [x, y] = domeP((i / NT) * TAU, (j / (NP * 2)) * Math.PI / 2); j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
    }
    // 纬线
    for (let j = 1; j < NP; j++) { ctx.beginPath();
      for (let i = 0; i <= NT; i++) { const [x, y] = domeP((i / NT) * TAU, (j / NP) * Math.PI / 2); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.closePath(); ctx.stroke(); }
    // 底环（前缘提亮，玻璃边缘的反光）
    ctx.lineWidth = Math.max(1.2, 0.26 * u);
    for (let i = 0; i <= NT; i++) { const [x, y] = domeP((i / NT) * TAU, 0), [x2, y2] = domeP(((i + 1) / NT) * TAU, 0);
      const front = y > Y0 ? 1 : 0.35;
      ctx.strokeStyle = rgba('#4589FF', (0.25 + 0.5 * front) * op); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke(); }
    const [ax, ay] = domeP(0, 0), g = ctx.createRadialGradient(ax, ay - R * 0.75, 0, ax, ay - R * 0.5, R * 1.5);
    g.addColorStop(0, rgba('#FFFFFF', 0.85 * op)); g.addColorStop(0.45, rgba('#D0E2FF', 0.28 * op)); g.addColorStop(1, rgba('#D0E2FF', 0));
    ctx.fillStyle = g; ctx.beginPath();
    for (let i = 0; i <= NT; i++) { const [x, y] = domeP((i / NT) * TAU, 0); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    for (let j = NP * 2; j >= 0; j--) { const [x, y] = domeP(0, (j / (NP * 2)) * Math.PI / 2); ctx.lineTo(x, y); }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawCracks(t) {
    const a = sm((t - A.撞击) / 0.12) * (1 - sm((t - A.碎裂) / 0.1));
    if (a <= 0.01) return;
    ctx.save(); ctx.strokeStyle = rgba('#FFFFFF', 0.9 * a); ctx.lineWidth = Math.max(1, 0.28 * u);
    const R2g = rng(5);
    for (let i = 0; i < 11; i++) {
      const ang = R2g() * TAU, len = R * (0.5 + R2g() * 0.85); let x = HIT[0], y = HIT[1];
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let d = 1; d <= 5; d++) { const r = (d / 5) * len;
        x = HIT[0] + Math.cos(ang + (R2g() - 0.5) * 0.5) * r; y = HIT[1] + Math.sin(ang + (R2g() - 0.5) * 0.5) * r * 0.8; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawShards(t, front) {
    const age = t - A.碎裂; if (age <= 0 || age > 3.6) return;
    ctx.save();
    for (const sh of shards) {
      if ((sh.gy >= Y0) !== front) continue;
      const a = age / sh.life; if (a >= 1) continue;
      const al = 1 - sm(a);
      const x = sh.gx + sh.vx * age + Math.sin(age * 2.2 + sh.sway) * 8 * age;
      const y = sh.gy + sh.vy * age + 420 * age * age;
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
    for (const sp of sparks) { const a = 1 - age / sp.life; if (a <= 0) continue;
      ctx.globalAlpha = a * 0.9; ctx.beginPath();
      ctx.arc(HIT[0] + Math.cos(sp.a) * sp.sp * age * (1 - age * 0.35), HIT[1] + Math.sin(sp.a) * sp.sp * age + 300 * age * age, sp.size, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  // 撞击白闪
  function drawFlash(t) {
    const a = (t < A.碎裂 ? sm((t - A.撞击) / 0.1) : 1 - sm((t - A.碎裂) / 0.28));
    if (a <= 0.01) return;
    const g = ctx.createRadialGradient(HIT[0], HIT[1], 0, HIT[0], HIT[1], R * 1.1);
    g.addColorStop(0, rgba('#FFFFFF', 0.95 * a)); g.addColorStop(0.35, rgba('#D0E2FF', 0.55 * a)); g.addColorStop(1, rgba('#D0E2FF', 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(HIT[0], HIT[1], R * 1.1, 0, TAU); ctx.fill();
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);

    drawDome(t);
    drawCracks(t);
    drawShards(t, false);                       // 远侧的玻璃

    const cy = yAt(t);
    const items = list.map(it => { const q = place(it, t, {}); return { it, q }; }).sort((a, b) => a.q.depth - b.q.depth);
    for (const { it, q } of items) drawPetal(ctx, cx + q.sx, cy + q.sy, PETAL * it.size, q.ang, q.flip, it.tone, it.alpha);

    drawShards(t, true);                        // 近侧的玻璃（撞穿前会盖在蝴蝶前面；穿出后蝴蝶始终在前，保持可见）
    drawSparks(t);
    drawFlash(t);
    ctx.globalAlpha = 1;
  }
  return { render };
}
