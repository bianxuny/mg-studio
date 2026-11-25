// 共舞 —— 画面层（草稿 v1）
// 背景完全复用 11（暖色莫尔纹 + 涡旋 + 纸纹）；两只蝴蝶（一蓝一紫）从画面下方一起升起，
// 绕着同一个中心一前一后地转、交换位置、贴近又分开，最后一起螺旋飞出画面；每一步都牵动身下的波纹。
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
    gap: 26,                   // 网点间距（px @1080）
    swirl: 1.75,               // 涡旋强度（弧度，靠中心最大）
    ring0: 0.50,               // 涡旋的作用半径（× 画面宽）
    wave: 11,                  // 整体的缓慢起伏
    hollow: 0.30,              // 空心短划的比例
  },
  ripple: { speed: 520, width: 84, push: 46, twist: 0.85, life: 2.3 },
  pillScale: 0.95,
  wingspan: 0.4,
  el: 45,
  flapHz: [2.0, 3.0],
  wing: { mid: 30, amp: 28 },
  down: 0.6,
  shed: 300,
  // 共舞：两只蝶绕同一个中心画椭圆，相差半个周期；半径会呼吸（贴近—散开—再贴近）
  dance: {
    rx: [[0.0, 62], [2.3, 96], [3.5, 52], [4.4, 108], [5.5, 88], [6.7, 26]],   // 横向半径（px）
    ry: 0.52,                                                                   // 纵向半径 = 横向 × 这个
    spin: [[0.0, 0.75], [2.4, 1.5], [4.6, 2.1], [6.6, 2.6]],                    // 转动的角速度（rad/s）
    front: 0.10,                                                                // 转到前面时放大多少（模拟远近）
  },
  actors: [
    { hues: 'blue',   seed: 17,  phase: 0 },
    { hues: 'purple', seed: 191, phase: Math.PI },
  ],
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

  // ── 3. 共同的上升中心线（关键点 + 每段缓动）：从画面下方升到中上部，共舞，最后一起飞出 ──
  const PATH = [
    [0.00, 1.08, 'io'], [0.85, 0.99, 'io'],
    [2.30, 0.760, 'in'],      // 第一段提速
    [3.10, 0.660, 'out'],     // 滑一下
    [4.30, 0.500, 'in'],      // 第二段提速
    [5.50, 0.455, 'io'],      // 共舞：在中上部停留
    [6.80, -0.20, 'in3'],     // 一起螺旋冲出画面
  ];
  const EASE = { io: sm, out: x => 1 - (1 - x) * (1 - x), in: x => x * x, in3: x => x * x * x };
  const cyAt = t => {
    if (t <= PATH[0][0]) return PATH[0][1] * H;
    for (let i = 1; i < PATH.length; i++) if (t <= PATH[i][0]) {
      const [t0, y0] = PATH[i - 1], [t1, y1] = PATH[i], k = clamp((t - t0) / (t1 - t0));
      return lerp(y0, y1, EASE[PATH[i][2]](k)) * H;
    }
    return -0.40 * H;
  };
  const vCenter = t => Math.abs(cyAt(t + 0.004) - cyAt(t - 0.004)) / 0.008;

  // 半径与转动：都按关键点平滑插值（逐帧确定性）
  const key = (arr, t) => { if (t <= arr[0][0]) return arr[0][1];
    for (let i = 1; i < arr.length; i++) if (t <= arr[i][0]) return lerp(arr[i - 1][1], arr[i][1], sm((t - arr[i - 1][0]) / (arr[i][0] - arr[i - 1][0])));
    return arr[arr.length - 1][1]; };
  const rxAt = t => key(CONFIG.dance.rx, t) * (1 - 0.55 * sm((t - 6.4) / 0.5));   // 冲出时收拢
  const DT = 1 / 240, TH = [0];                                                    // 共舞的相位（两只相差 π）
  for (let t = 0; t < END + 0.4; t += DT) TH.push(TH[TH.length - 1] + key(CONFIG.dance.spin, t) * DT);
  const tab = (arr, t) => { const i = clamp(t / DT, 0, arr.length - 2), a = Math.floor(i); return lerp(arr[a], arr[a + 1], i - a); };

  // 每只蝶的屏幕位置：中心 + 椭圆轨道（phase 相差 π）
  const at = (cfg, t) => {
    const th = tab(TH, t) + cfg.phase, rx = rxAt(t), ry = rx * CONFIG.dance.ry;
    // 起势：还没开始转的时候，两只在中心两侧并排
    const blend = sm((t - 0.8) / 1.2);
    const x = cx + lerp(cfg.phase === 0 ? -rx : rx, rx * Math.cos(th), blend);
    const y = cyAt(t) + lerp(0, ry * Math.sin(th), blend);
    const front = Math.sin(th);                       // >0：转到前面
    return { x, y, front, sc: 1 + CONFIG.dance.front * front * blend, speed: 0 };
  };

  // ── 4. 波纹源：两只蝶经过的每一处都留一个波心 ──
  const samples = [];
  for (let t = 0.5; t < END; t += 0.05) {
    for (const cfg of CONFIG.actors) {
      const a0 = at(cfg, t), p0 = at(cfg, t + 0.02);
      const v = Math.hypot(p0.x - a0.x, p0.y - a0.y) / 0.02;
      const boost = t > 6.2 && t < 6.9 ? 1.8 : 1;
      samples.push({ t, x: a0.x, y: a0.y, amp: clamp((v - 90) / 900) * boost });
    }
  }

  // ── 5. 振翅与花瓣（两只各自一套，扇翅相位错开，避免完全同步）──
  const wave = p => { const x = ((p / TAU) % 1 + 1) % 1, d = CONFIG.down;
    return x < d ? lerp(-1, 1, sm(x / d)) : lerp(1, -1, sm((x - d) / (1 - d))); };
  const RIGHT = [R2, 0, -R2], FWD = [0, 1, 0], UP = [R2, 0, R2];
  const bars = CONFIG.actors.map((cfg, i) => {
    const B = loadButterfly({ seed: cfg.seed, spacing: 18, drifters: 90, hues: cfg.hues, mirror: true });
    const F = bfPetals(B), sc = (PILL_LEN * CONFIG.wingspan) / B.span;
    const ph0 = i * 1.7;
    return { cfg, F, list: F.list, sc,
      alphaAt: t => clamp(CONFIG.wing.mid + CONFIG.wing.amp * wave(t * TAU * lerp(CONFIG.flapHz[0], CONFIG.flapHz[1], clamp(vCenter(t) / 900)) + ph0), 2, 82) * DEG,
      place: (it, pose, out) => bfPlace(it, F.rootF, pose, out) };
  });
  const RS = rng(53), shed = [];
  const edgeIdxOf = b => b.list.map((p, i) => i).filter(i => b.list[i].wing && (b.list[i].e < 0.45 || b.list[i].drift));
  for (const b of bars) {
    const edges = edgeIdxOf(b), tmp = {};
    for (let j = 0; j < CONFIG.shed; j++) {
      const ts = 0.7 + RS() * (END - 1.2), it = b.list[edges[Math.floor(RS() * edges.length)]], P0 = at(b.cfg, ts);
      b.place(it, { alpha: b.alphaAt(ts), right: RIGHT, fwd: FWD, up: UP, s: b.sc * P0.sc, el }, tmp);
      shed.push({ ts, x0: P0.x + tmp.sx, y0: P0.y + tmp.sy, vx: (tmp.sx > 0 ? 1 : -1) * (12 + RS() * 34) + (RS() - 0.5) * 12,
        life: 2.4 + RS() * 2.2, tones: it.tone, size: PETAL * (0.9 + RS() * 0.55) * P0.sc, spin: (RS() - 0.5) * 5, ph: RS() * TAU,
        a: 0.5 + RS() * 0.4 });
    }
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
      if (m.hollow) { ctx.strokeStyle = m.col; ctx.lineWidth = Math.max(0.9, m.wid * 0.22); ctx.globalAlpha = m.a * (0.85 + 0.3 * kk); ctx.stroke(); }
      else { ctx.fillStyle = m.col; ctx.globalAlpha = Math.min(1, m.a * (1 + 0.3 * kk)); ctx.fill(); }
      ctx.restore();
    }

    // 纸纹
    ctx.globalAlpha = 0.5; ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = grainPat; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;

    // 两只蝶：远的那只先画
    const list2 = bars.map(b => { const P0 = at(b.cfg, t); return { b, P0 }; }).sort((p, q) => p.P0.front - q.P0.front);
    for (const { b, P0 } of list2) {
      if (P0.y < -H * 0.25 || P0.y > H * 1.25) continue;
      const hg = ctx.createRadialGradient(P0.x, P0.y, 0, P0.x, P0.y, PILL_LEN * 0.85);
      hg.addColorStop(0, 'rgba(255,255,255,0.55)'); hg.addColorStop(0.5, 'rgba(255,255,255,0.26)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(P0.x, P0.y, PILL_LEN * 0.85, 0, TAU); ctx.fill();
      const al = b.alphaAt(t);
      const items = b.list.map(it => { const q = b.place(it, { alpha: al, right: RIGHT, fwd: FWD, up: UP, s: b.sc * P0.sc, el }, {}); return { it, q }; })
        .sort((p, q) => p.q.depth - q.q.depth);
      const vNow = vCenter(t), gh = clamp((vNow - 500) / 700), st = 1 + 0.14 * clamp((vNow - 900) / 1600);
      if (gh > 0.02) for (const [dy, aa] of [[44, 0.18], [92, 0.09]]) for (const { it, q } of items)
        drawPetal(ctx, P0.x + q.sx, P0.y + dy + q.sy * st, PETAL * it.size * P0.sc, q.ang, q.flip, it.tone, it.alpha * aa * gh);
      for (const { it, q } of items) drawPetal(ctx, P0.x + q.sx, P0.y + q.sy * st, PETAL * it.size * P0.sc, q.ang, q.flip, it.tone, it.alpha);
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
