// 破镜 —— 画面层（草稿 v1）
// 背景：暖色莫尔纹。奶油底上排满橙 / 红 / 白的短划，整体被扭曲成一个涡旋（环 + 切向旋转 + 起伏）；
// 蝴蝶沿中心加速上升，每一次提速都在身后荡开一圈波纹，把图案推开、扭转、短暂放大。
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, TAU, DEG, rgba } from '../../core/math.js';
import { createIso } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { drawPetal } from '../../core/elements/petal.js';
import { CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';

const sm = x => ss(clamp(x));
const R2 = Math.SQRT1_2;

export const CONFIG = {
  pat: {
    bg: '#FCF3E7',
    center: [0.455, 0.50],     // 涡心（占画面）
    gap: 23,                   // 网点间距（px @1080）
    swirl: 1.75,               // 涡旋强度（弧度，靠中心最大）
    ring0: 0.50,               // 涡旋的作用半径（× 画面宽）
    wave: 11,                  // 整体的缓慢起伏
    hollow: 0.30,              // 空心短划的比例
  },
  ripple: { speed: 520, width: 84, push: 46, twist: 0.85, life: 2.3 },
  pillScale: 0.95,
  wingspan: 0.4,
  el: 45,
  flapHz: [2.0, 3.4],
  wing: { mid: 30, amp: 28 },
  down: 0.6,
  shed: 240,
};

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const u = createIso(W, H).u, k = CONFIG.pillScale * u;
  const PILL_LEN = 2 * (CAPSULE.Lc / 2 + CAPSULE.r) * k;
  const B = loadButterfly({ seed: 17, spacing: 18, drifters: 90, hues: 'blue', mirror: true }), BF = bfPetals(B), list = BF.list;
  const s = (PILL_LEN * CONFIG.wingspan) / B.span, PETAL = 46 * s, el = CONFIG.el * DEG;
  const cx = W / 2, A = ACTS, END = A.结束;

  // ── 1. 图案的短划：极坐标网格 + 涡旋 + 起伏 ──
  const PT = CONFIG.pat, CX = W * PT.center[0], CY = H * PT.center[1];
  const diag = Math.hypot(W, H);
  // 颜色源：每个点一个色与位置，取距离倒数加权（形成大块的柔和色区）
  const SRC = [
    { c: [255, 255, 255], p: [0.02, 0.14] },
    { c: [255, 236, 214], p: [0.19, 0.30] },
    { c: [255, 138, 40], p: [0.52, 0.42] },
    { c: [255, 196, 45], p: [0.98, 0.10] },
    { c: [228, 44, 22], p: [0.14, 0.97] },
    { c: [255, 96, 24], p: [0.92, 0.88] },
  ];
  const colAt = (x, y) => {
    const ux = x / W, vy = y / H; let r = 0, g = 0, b = 0, ws = 0;
    for (const q of SRC) {
      const dx = ux - q.p[0], dy = vy - q.p[1], d2 = dx * dx + dy * dy + 0.006;
      const w = 1 / (d2 * d2); r += q.c[0] * w; g += q.c[1] * w; b += q.c[2] * w; ws += w;
    }
    return `rgb(${Math.round(r / ws)},${Math.round(g / ws)},${Math.round(b / ws)})`;
  };

  const RP = rng(21), marks = [];
  const SP = PT.gap, SW = PT.swirl, R0 = W * PT.ring0;
  for (let gy = -H * 0.55; gy < H * 1.55; gy += SP) {
    for (let gx = -W * 0.55; gx < W * 1.55; gx += SP) {
      const jx = (RP() - 0.5) * SP * 0.22, jy = (RP() - 0.5) * SP * 0.22;
      const dx0 = gx + jx - CX, dy0 = gy + jy - CY, d0 = Math.hypot(dx0, dy0);
      // 涡旋：越靠中心拧得越厉害；外围是一张斜方格
      const sw = SW * Math.exp(-d0 / R0) + 0.10;
      const c = Math.cos(sw), s2 = Math.sin(sw);
      let x = CX + dx0 * c - dy0 * s2, y = CY + (dx0 * s2 + dy0 * c) * 0.96;
      // 缓慢的横向起伏，让方格不像印刷网点那么死板
      x += PT.wave * Math.sin(y * 0.006 + d0 * 0.004);
      y += PT.wave * 0.7 * Math.sin(x * 0.0051 + 0.8);
      if (x < -70 || x > W + 70 || y < -70 || y > H + 70) continue;
      // 尺寸：两重低频场 → 有的地方连成长划，有的地方只剩小点
      const f1 = Math.sin(x * 0.0041 + y * 0.0030 + 1.1), f2 = Math.sin(x * 0.0079 - y * 0.0052 + 2.4);
      const sz = clamp(0.66 + 0.34 * f1 + 0.22 * f2 + (RP() - 0.5) * 0.18, 0.22, 1.6);
      const len = (14 + 30 * sz) * (0.85 + RP() * 0.3), wid = (5.5 + 7.5 * sz) * (0.9 + RP() * 0.2);
      const tiny = RP() < 0.09;
      marks.push({ x, y, ang: sw + Math.PI / 2, len: tiny ? wid : len, wid: tiny ? wid : wid,
        col: colAt(x, y), a: 0.84 + RP() * 0.16, hollow: !tiny && RP() < PT.hollow });
    }
  }

  // ── 2. 纸纹颗粒（一次生成，平铺）──
  const grain = document.createElement('canvas'); grain.width = grain.height = 200;
  { const g = grain.getContext('2d'), im = g.createImageData(200, 200), R = rng(3);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = 60 + R() * 160; im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
      im.data[i + 3] = R() < 0.42 ? 18 + R() * 26 : 0;
    }
    g.putImageData(im, 0, 0); }
  const grainPat = ctx.createPattern(grain, 'repeat');

  // ── 3. 蝴蝶的上升：底速 + 两段钟形提速（同 08/09 的节奏）──
  const rawV = t => t < 0.7 ? 0 : (55 + 150 * Math.exp(-(((t - 1.95) / 0.55) ** 2))
    + 210 * Math.exp(-(((t - 3.45) / 0.60) ** 2)) + 1250 * Math.exp(-(((t - 4.72) / 0.42) ** 2)));
  const DT = 1 / 240, I = [0], Ph = [0];
  const hz = t => lerp(CONFIG.flapHz[0], CONFIG.flapHz[1], clamp(rawV(t) / 340));
  for (let t = 0; t < END + 0.4; t += DT) { I.push(I[I.length - 1] + rawV(t) * DT); Ph.push(Ph[Ph.length - 1] + TAU * hz(t) * DT); }
  const tab = (arr, t) => { const i = clamp(t / DT, 0, arr.length - 2), a = Math.floor(i); return lerp(arr[a], arr[a + 1], i - a); };
  const y0 = H * 1.02, y1 = -H * 0.16, scale = (y0 - y1) / tab(I, END * 0.86);
  const yAt = t => y0 - tab(I, t) * scale;
  const speedAt = t => Math.abs(yAt(t + 0.004) - yAt(t - 0.004)) / 0.008;

  // ── 4. 波纹源：蝴蝶经过的每一处都留一个波心 ──
  const samples = [];
  for (let t = 0.5; t < END; t += 0.055) {
    const v = speedAt(t);
    samples.push({ t, x: cx, y: yAt(t), amp: clamp((v - 120) / 1100) });
  }

  // ── 5. 振翅与花瓣 ──
  const wave = p => { const x = ((p / TAU) % 1 + 1) % 1, d = CONFIG.down;
    return x < d ? lerp(-1, 1, sm(x / d)) : lerp(1, -1, sm((x - d) / (1 - d))); };
  const alphaAt = t => clamp(CONFIG.wing.mid + CONFIG.wing.amp * wave(tab(Ph, t)), 2, 82) * DEG;
  const RIGHT = [R2, 0, -R2], FWD = [0, 1, 0], UP = [R2, 0, R2];
  const place = (it, t, out) => bfPlace(it, BF.rootF, { alpha: alphaAt(t), right: RIGHT, fwd: FWD, up: UP, s, el }, out);

  const RS = rng(53), tmp = {}, shed = [];
  const edgeIdx = list.map((p, i) => i).filter(i => list[i].wing && (list[i].e < 0.45 || list[i].drift));
  for (let j = 0; j < CONFIG.shed; j++) {
    const ts = 0.7 + RS() * (END - 1.2), it = list[edgeIdx[Math.floor(RS() * edgeIdx.length)]];
    place(it, ts, tmp);
    shed.push({ ts, x0: cx + tmp.sx, y0: yAt(ts) + tmp.sy, vx: (tmp.sx > 0 ? 1 : -1) * (12 + RS() * 34) + (RS() - 0.5) * 12,
      life: 2.4 + RS() * 2.2, tones: it.tone, size: PETAL * (0.9 + RS() * 0.55), spin: (RS() - 0.5) * 5, ph: RS() * TAU,
      a: 0.5 + RS() * 0.4 });
  }

  // ── 绘制 ──
  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = PT.bg; ctx.fillRect(0, 0, W, H);

    const R = CONFIG.ripple, active = [];
    for (const q of samples) { const age = t - q.t; if (age > 0.02 && age < R.life && q.amp > 0.008) active.push({ ...q, age }); }

    for (const m of marks) {
      let px = m.x, py = m.y, ang = m.ang, kk = 0;
      for (const q of active) {
        const dx = m.x - q.x, dy = m.y - q.y, d = Math.hypot(dx, dy) || 1;
        const front = q.age * R.speed, w = R.width + q.age * 44;
        const qq = (d - front) / w; if (qq > 2.6 || qq < -2.6) continue;
        const gq = Math.exp(-qq * qq) * Math.exp(-q.age / 1.25) * q.amp;
        const kq = (qq * 0.85 + 0.40) * gq;   // 行进波：波峰前推、波谷回拉
        if (Math.abs(kq) < 0.006) continue;
        px += (dx / d) * kq * R.push; py += (dy / d) * kq * R.push; ang += kq * R.twist; kk += kq;
      }
      const grow = 1 + 0.22 * Math.min(kk, 1.4);
      ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
      ctx.beginPath(); ctx.ellipse(0, 0, (m.len * grow) / 2, (m.wid * grow) / 2, 0, 0, TAU);
      if (m.hollow) { ctx.strokeStyle = m.col; ctx.lineWidth = Math.max(1.2, m.wid * 0.30); ctx.globalAlpha = m.a * (0.85 + 0.3 * kk); ctx.stroke(); }
      else { ctx.fillStyle = m.col; ctx.globalAlpha = Math.min(1, m.a * (1 + 0.3 * kk)); ctx.fill(); }
      ctx.restore();
    }

    // 纸纹
    ctx.globalAlpha = 0.5; ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = grainPat; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;

    // 蝴蝶
    const yb = yAt(t);
    if (yb > -H * 0.2 && yb < H * 1.2) {
      const hg = ctx.createRadialGradient(cx, yb, 0, cx, yb, PILL_LEN * 0.85);
      hg.addColorStop(0, 'rgba(255,255,255,0.62)'); hg.addColorStop(0.5, 'rgba(255,255,255,0.32)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(cx, yb, PILL_LEN * 0.85, 0, TAU); ctx.fill();
      const items = list.map(it => { const q = place(it, t, {}); return { it, q }; }).sort((p, q) => p.q.depth - q.q.depth);
      const gh = clamp((speedAt(t) - 900) / 1200);
      if (gh > 0.02) for (const [dy, al] of [[54, 0.14], [112, 0.06]]) for (const { it, q } of items)
        drawPetal(ctx, cx + q.sx, yb + dy + q.sy, PETAL * it.size, q.ang, q.flip, it.tone, it.alpha * al * gh);
      for (const { it, q } of items) drawPetal(ctx, cx + q.sx, yb + q.sy, PETAL * it.size, q.ang, q.flip, it.tone, it.alpha);
    }
    for (const d of shed) {
      const age = t - d.ts; if (age <= 0 || age >= d.life) continue;
      const mm = (1 - Math.exp(-age * 1.5)) / 1.5;
      drawPetal(ctx, d.x0 + d.vx * mm + Math.sin(age * 3 + d.ph) * 3, d.y0 + 40 * age + 22 * age * age,
        d.size, d.spin * age + d.ph, Math.cos(age * 4 + d.ph), d.tones, d.a * Math.pow(1 - age / d.life, 1.2) * sm(age / 0.15));
    }
    ctx.globalAlpha = 1;
  }
  return { render, stats: { marks: marks.length } };
}
