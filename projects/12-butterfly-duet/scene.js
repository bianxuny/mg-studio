// 共舞 —— 画面层（草稿 v3：一只蝶 + 它的影子）
// 背景复用 11 的莫尔纹；主体只有一只蝶，和它自己的黑色投影一起在空中翩翩起舞：
// 影子滞后半拍、错开一段、反向拧一点，于是两个形体在「8」字舞步里不断交错；
// 蝶与影各自在背景上荡开波纹，两套波纹互相干涉。
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, TAU, DEG } from '../../core/math.js';
import { createIso } from '../../core/iso.js';
import { drawPetal } from '../../core/elements/petal.js';
import { CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';

const sm = x => ss(clamp(x));
const R2 = Math.SQRT1_2;
const DARK = { hi: '#3B2A1E', lo: '#150E08' };     // 投影的墨色（暖黑，和奶油底相配）

export const CONFIG = {
  pat: {
    bg: '#FCF3E7',
    center: [0.455, 0.50],     // 涡心（占画面）
    gap: 26,
    swirl: 1.75,
    ring0: 0.50,
    wave: 11,
    hollow: 0.30,
  },
  ripple: { speed: 520, width: 84, push: 46, twist: 0.85, life: 2.3 },
  pillScale: 0.95,
  wingspan: 0.4,
  el: 45,
  flapHz: [1.6, 2.6],
  wing: { mid: 30, amp: 28 },
  down: 0.6,
  // 舞步：「8」字。A = 横向半径（× 画面宽），B = 纵向与横向之比，rise = 全片上浮（× 画面高）
  dance: { A: 0.155, B: 0.72, rise: 0.06, roll: 0.13, scale: 1.95,
    amp: [[0.0, 0.30], [1.0, 0.62], [2.4, 1.00], [3.6, 0.52], [5.0, 0.95], [6.2, 0.6], [7.2, 0.18]],
    spin: [[0.0, 0.85], [2.2, 1.35], [4.2, 1.05], [5.4, 1.55], [7.2, 1.15]] },
  // 影子：滞后（秒）、偏移（世界单位）、额外旋转（度）、缩放、不透明度
  shadow: { lag: 0.30, dx: 19, dy: 13, rot: -24, sc: 1.06, alpha: 0.86 },
};

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const u = createIso(W, H).u, k = CONFIG.pillScale * u;
  const PILL_LEN = 2 * (CAPSULE.Lc / 2 + CAPSULE.r) * k;
  const el = CONFIG.el * DEG, cx = W / 2, A = ACTS, END = A.结束;
  const B = loadButterfly({ seed: 17, spacing: 18, drifters: 90, hues: 'blue', mirror: true }), F = bfPetals(B);
  const BF = { F, list: F.list, sc: (PILL_LEN * CONFIG.wingspan) / B.span };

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
      const sz = clamp(0.62 + 0.30 * f1 + 0.20 * f2 + (RP() - 0.5) * 0.14, 0.20, 1.22);
      const len = (10 + 21 * sz) * (0.88 + RP() * 0.24), wid = (4.2 + 5.2 * sz) * (0.92 + RP() * 0.16);
      const tiny = RP() < 0.10;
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

  const RIGHT = [R2, 0, -R2], FWD = [0, 1, 0], UP = [R2, 0, R2];
  const wave = p => { const x = ((p / TAU) % 1 + 1) % 1, d = CONFIG.down;
    return x < d ? lerp(-1, 1, sm(x / d)) : lerp(1, -1, sm((x - d) / (1 - d))); };
  const key = (arr, t) => { if (t <= arr[0][0]) return arr[0][1];
    for (let i = 1; i < arr.length; i++) if (t <= arr[i][0]) return lerp(arr[i - 1][1], arr[i][1], sm((t - arr[i - 1][0]) / (arr[i][0] - arr[i - 1][0])));
    return arr[arr.length - 1][1]; };

  // ── 舞步：一个「8」字（利萨如），半径随段落呼吸；整体极缓慢上浮 ──
  const D = CONFIG.dance;
  const DT = 1 / 240, TH2 = [0], FORE = [0];
  for (let t = 0; t < END + 0.3; t += DT) TH2.push(TH2[TH2.length - 1] + key(D.spin, t) * DT);
  const tab = (arr, t) => { const i = clamp(t / DT, 0, arr.length - 2), a = Math.floor(i); return lerp(arr[a], arr[a + 1], i - a); };

  const poseAt = t => {
    const th = tab(TH2, t), a = key(D.amp, t);
    const A = W * D.A * a, B = A * D.B;
    const x = CX + A * Math.sin(th);
    const y = CY + B * Math.sin(2 * th + 0.65) - H * D.rise * clamp(t / END, 0, 1);
    return { x, y, th, a, rot: D.roll * Math.sin(th * 2 + 0.4) };
  };
  const speedOf = t => { const p = poseAt(t + 0.01), q = poseAt(t - 0.01); return Math.hypot(p.x - q.x, p.y - q.y) / 0.02; };
  for (let t = 0; t < END + 0.3; t += DT) {
    const hz = lerp(CONFIG.flapHz[0], CONFIG.flapHz[1], clamp(speedOf(t) / 420));
    FORE.push(FORE[FORE.length - 1] + TAU * hz * DT);
  }
  const flapAt = (t, ph) => clamp(CONFIG.wing.mid + CONFIG.wing.amp * wave(tab(FORE, t) + ph), 2, 82) * DEG;

  // ── 影子：滞后 lag 秒、偏移一段距离、再反向拧一点；扇翅也错开 ──
  const SH = CONFIG.shadow;
  const shadowOf = t => { const p = poseAt(t - SH.lag); return { x: p.x + SH.dx * u, y: p.y + SH.dy * u, rot: p.rot + SH.rot * DEG }; };

  function drawBF(x, y, sc, wingA, rot, dark, alpha) {
    const items = BF.list.map(it => { const q = bfPlace(it, BF.F.rootF, { alpha: wingA, right: RIGHT, fwd: FWD, up: UP, s: BF.sc * sc, el }, {});
      return { it, q }; }).sort((p, q) => p.q.depth - q.q.depth);
    const c = Math.cos(rot), sn = Math.sin(rot);
    for (const { it, q } of items) {
      const dx = q.sx * c - q.sy * sn, dy = q.sx * sn + q.sy * c;
      drawPetal(ctx, x + dx, y + dy, 46 * BF.sc * it.size * sc * (dark ? 1.12 : 1), q.ang + rot, q.flip, dark ? DARK : it.tone, it.alpha * alpha);
    }
  }

  // ── 波纹：蝶与影各留一套波心，互相干涉 ──
  const samples = [];
  for (let t = 0.4; t < END; t += 0.05) {
    const p = poseAt(t), s = shadowOf(t), amp = clamp((speedOf(t) - 60) / 300) * (0.55 + 0.9 * key(D.amp, t));
    samples.push({ t, x: p.x, y: p.y, amp });
    samples.push({ t: t + 0.02, x: s.x, y: s.y, amp: amp * 0.8 });
  }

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
        const kq = (qq * 0.85 + 0.40) * gq;
        if (Math.abs(kq) < 0.006) continue;
        px += (dx / d) * kq * R.push; py += (dy / d) * kq * R.push; ang += kq * R.twist; kk += kq;
      }
      const grow = 1 + 0.22 * Math.min(kk, 1.4);
      ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
      ctx.beginPath(); ctx.ellipse(0, 0, (m.len * grow) / 2, (m.wid * grow) / 2, 0, 0, TAU);
      if (m.hollow) { ctx.strokeStyle = m.col; ctx.lineWidth = Math.max(0.9, m.wid * 0.22); ctx.globalAlpha = m.a * (0.85 + 0.3 * kk); ctx.stroke(); }
      else { ctx.fillStyle = m.col; ctx.globalAlpha = Math.min(1, m.a * (1 + 0.3 * kk)); ctx.fill(); }
      ctx.restore();
    }

    ctx.globalAlpha = 0.5; ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = grainPat; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;

    const P0 = poseAt(t), S0 = shadowOf(t), sc = CONFIG.dance.scale, a0 = sm((t - 0.15) / 0.8);
    drawBF(S0.x, S0.y, sc * SH.sc, flapAt(t - SH.lag, 0.9), S0.rot, true, SH.alpha * a0);
    drawBF(P0.x, P0.y, sc, flapAt(t, 0), P0.rot, false, a0);
    ctx.globalAlpha = 1;
  }
  return { render };
}
