// 蝶舞花园 —— 画面层
// 花园完全复用 core/elements/garden.js（与 02 同一套布局、密度、花尺寸）；
// 蝴蝶复用 09 的 butterfly.js，尺寸公式相同（翼展 = 药丸长 × 0.4，scale = 1.0）。
// 蝴蝶从画面左侧低空掠入，贴着花头飞过；它经过的地方，花瓣被掀离花朵，
// 最后（5s）整个花园的花瓣一起升空、漫天飞舞。
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, TAU, DEG } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { GARDEN, layoutGarden, drawFlower, shape } from '../../core/elements/garden.js';
import { CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';

const sm = x => ss(clamp(x));
const R2 = Math.SQRT1_2;
const TONES = [
  { hi: '#A6C8FF', lo: '#4589FF' },
  { hi: '#78A9FF', lo: '#0F62FE' },
  { hi: '#C9DDFF', lo: '#78A9FF' },
];

export const CONFIG = {
  pillScale: 0.95,
  wingspan: 0.4,          // 与 06–13 同一个尺寸公式
  el: 35.26,              // 与等距地面一致的相机仰角
  wing: { mid: 30, amp: 28 },
  down: 0.6,
  // 蝴蝶的屏幕轨迹（占画面比例）：左侧画外 → 贴着花海左缘 → 越过花海上沿 → 盘旋升空
  path: [
    [0.60, -0.16, 0.610, 'io'],
    [1.70, 0.14, 0.585, 'out'],
    [2.95, 0.34, 0.548, 'in'],      // 提速 1
    [3.95, 0.49, 0.516, 'io'],
    [4.55, 0.525, 0.545, 'io'],     // 蓄势：往下沉一点
    [5.35, 0.555, 0.425, 'in'],     // 拉起
    [7.90, 0.50, -0.14, 'io'],      // 盘旋着飞出画面顶
  ],
  petal: {
    wave1: [2.15, 4.60],    // 第一波：随蝴蝶经过逐朵摘瓣
    wave2: 5.00,            // 第二波：全园同时
    count: [4, 5],          // 每朵花第一波 / 第二波掉几片
    size: 21,               // 花瓣长度（px @u=6.5）
  },
};

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  const A = ACTS, END = A.结束;

  // ── 花园：与 02 同一套数据 ──
  const flowers = layoutGarden();
  const inner = flowers.filter(f => f.band < 0);
  const ring = [0, 1, 2].map(b => ({ far: flowers.filter(f => f.band === b && f.X + f.Z < 0), near: flowers.filter(f => f.band === b && f.X + f.Z >= 0) }));
  console.log('[garden] inner', inner.length, 'ring', flowers.length - inner.length);

  // 每朵花：屏幕落点、花头位置、花头尺寸（用来把花瓣从花头位置甩出去）
  flowers.forEach((fl, i) => {
    fl.idx = i;
    const [x, y] = iso(fl.X, 0, fl.Z);
    const sh = shape(fl.o, fl.bend, fl.stem, fl.tone), k = GARDEN.flowerScale * u * fl.s;
    fl.sx = x; fl.sy = y;
    fl.hx = x + (sh.ground[0] > 0 ? 0 : 0);
    fl.hy = y - (sh.L + 0.42 * (sh.height - sh.L)) * k;   // 花头中心（局部 y≈0 再下来一点）
    fl.k = k;
    fl.depth = fl.X + fl.Z;
  });

  // ── 蝴蝶轨迹（表驱动，逐帧确定性）──
  const EASE = { io: sm, in: x => x * x, out: x => 1 - (1 - x) * (1 - x), in3: x => x * x * x };
  const K = CONFIG.path;
  const bfAt = t => {
    if (t <= K[0][0]) return { x: K[0][1] * W, y: K[0][2] * H };
    for (let i = 1; i < K.length; i++) if (t <= K[i][0]) {
      const [t0, x0, y0] = K[i - 1], [t1, x1, y1] = K[i], k = EASE[K[i][3]](clamp((t - t0) / (t1 - t0)));
      return { x: lerp(x0, x1, k) * W, y: lerp(y0, y1, k) * H };
    }
    return { x: K[K.length - 1][1] * W, y: K[K.length - 1][2] * H };
  };
  const bfSpeed = t => { const a = bfAt(t - 0.01), b = bfAt(t + 0.01); return Math.hypot(b.x - a.x, b.y - a.y) / 0.02; };

  // ── 每朵花什么时候被掀：找蝴蝶飞得离它最近的那一刻 ──
  const RP = rng(83);
  const tPass = new Float32Array(flowers.length);
  for (let i = 0; i < flowers.length; i++) {
    const f = flowers[i]; let best = 1e9, bt = 2.2;
    for (let t = 0.6; t <= 4.6; t += 0.04) {
      const p = bfAt(t), d = Math.hypot(p.x - f.hx, p.y - f.hy);
      if (d < best) { best = d; bt = t; }
    }
    tPass[i] = clamp(bt + 0.05 + best / 520, CONFIG.petal.wave1[0], CONFIG.petal.wave1[1]);
  }

  // ── 花瓣粒子：每朵花两批 ──
  const petals = [];
  for (let i = 0; i < flowers.length; i++) {
    const f = flowers[i], k = f.k, n1 = f.ring ? 1 : CONFIG.petal.count[0], n2 = f.ring ? 2 : CONFIG.petal.count[1];
    const add = (batch, t0) => {
      for (let j = 0; j < batch; j++) {
        const ang = RP() * TAU, rad = RP() * 14 * k;
        petals.push({
          t0: t0 + RP() * 0.12,
          x: f.hx + Math.cos(ang) * rad, y: f.hy + Math.sin(ang) * rad * 0.6,
          vx: (RP() - 0.5) * 70, vy: -(90 + RP() * 120) * (f.ring ? 0.85 : 1),
          size: CONFIG.petal.size * (0.75 + RP() * 0.4) * (f.ring ? 0.9 : 1) * (k / 2.75),
          ang: RP() * TAU, spin: (RP() - 0.5) * 3.2, flip: 0.6 + RP() * 0.4, flipF: 2.5 + RP() * 3,
          tone: TONES[Math.floor(RP() * TONES.length)], a: (f.ring ? 0.6 : 0.95) * (0.7 + RP() * 0.3),
          ph: RP() * TAU, life: 3.2 + RP() * 2.0, depth: f.depth,
        });
      }
    };
    add(n1, tPass[i]);
    add(n2, CONFIG.petal.wave2 + (1 - clamp((f.depth + 60) / 120)) * 0.45);
  }
  console.log('[petals]', petals.length);

  // 花瓣按前后分两组：远的一半先画，近的一半画在花园前面
  for (const p of petals) p.near = p.depth >= 0;
  const petalsFar = petals.filter(p => !p.near), petalsNear = petals.filter(p => p.near);

  // ── 蝴蝶 ──
  const kk = CONFIG.pillScale * u, PILL_LEN = 2 * (CAPSULE.Lc / 2 + CAPSULE.r) * kk;
  const B = loadButterfly({ seed: 17, spacing: 18, drifters: 90, hues: 'purple', mirror: true }), F = bfPetals(B);
  const sc = (PILL_LEN * CONFIG.wingspan) / B.span, PETAL_LEN = 46 * sc;
  const el = CONFIG.el * DEG;
  const RIGHT = [R2, 0, -R2], FWD = [0, 1, 0], UP = [R2, 0, R2];
  const wave = p => { const x = ((p / TAU) % 1 + 1) % 1, d = CONFIG.down;
    return x < d ? lerp(-1, 1, sm(x / d)) : lerp(1, -1, sm((x - d) / (1 - d))); };
  const DT = 1 / 240, PH = [0];
  for (let t = 0; t < END + 0.3; t += DT) PH.push(PH[PH.length - 1] + TAU * lerp(1.7, 3.2, clamp(bfSpeed(t) / 700)) * DT);
  const tab = (arr, t) => { const i = clamp(t / DT, 0, arr.length - 2), a = Math.floor(i); return lerp(arr[a], arr[a + 1], i - a); };
  const wingAt = t => clamp(CONFIG.wing.mid + CONFIG.wing.amp * wave(tab(PH, t)), 2, 82) * DEG;

  function drawButterfly(t) {
    const p = bfAt(t);
    if (p.x < -W * 0.2 || p.y < -H * 0.25) return;
    const a = wingAt(t);
    const items = F.list.map(it => { const q = bfPlace(it, F.rootF, { alpha: a, right: RIGHT, fwd: FWD, up: UP, s: sc, el }, {});
      return { it, q }; }).sort((x, y) => x.q.depth - y.q.depth);
    for (const { it, q } of items) {
      ctx.globalAlpha = it.alpha;
      const len = PETAL_LEN * it.size, h = len / 2, w = len * 0.56, f = Math.abs(q.flip) < 0.06 ? 0.06 : q.flip;
      ctx.save(); ctx.translate(p.x + q.sx, p.y + q.sy); ctx.rotate(q.ang); ctx.scale(f, 1);
      ctx.fillStyle = f > 0 ? it.tone.hi : it.tone.lo;
      ctx.beginPath(); ctx.moveTo(0, h); ctx.bezierCurveTo(-w * 0.62, h * 0.92, -w * 0.6, -h * 0.5, 0, -h);
      ctx.bezierCurveTo(w * 0.6, -h * 0.5, w * 0.62, h * 0.92, 0, h); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // ── 花瓣（轻量绘制：不 new Path2D，导出时不拖帧）──
  function drawPetalList(list, t) {
    for (const p of list) {
      const age = t - p.t0;
      if (age <= 0 || age >= p.life) continue;
      const a = p.a * (1 - sm(age / p.life)) * sm(age / 0.12);
      if (a <= 0.004) continue;
      const drag = (1 - Math.exp(-age * 1.4)) / 1.4;
      const x = p.x + p.vx * drag + Math.sin(age * 2.2 + p.ph) * 12 * sm(age / 0.6);
      const y = p.y + p.vy * drag - 26 * age * age;
      const h = p.size / 2, w = p.size * 0.56, f = Math.abs(p.flip) < 0.06 ? 0.06 : p.flip;
      ctx.globalAlpha = a;
      ctx.save(); ctx.translate(x, y); ctx.rotate(p.ang + p.spin * age); ctx.scale(f, 1);
      ctx.fillStyle = f > 0 ? p.tone.hi : p.tone.lo;
      ctx.beginPath(); ctx.moveTo(0, h); ctx.bezierCurveTo(-w * 0.62, h * 0.92, -w * 0.6, -h * 0.5, 0, -h);
      ctx.bezierCurveTo(w * 0.6, -h * 0.5, w * 0.62, h * 0.92, 0, h); ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  // 花头：第一波摘掉大半（飞过的地方明显变稀），第二波摘光，留一个残苞
  const swayOf = (f, t) => {                       // 蝴蝶经过时，附近的花被气流带歪一下
    const p = bfAt(t), d = Math.hypot(p.x - f.hx, p.y - f.hy);
    const k = Math.exp(-(((d - 40) / 110) ** 2));
    return 0.6 * Math.sin(t * 1.3 + f.ph) + 5.5 * k * Math.sin(t * 6.5 + f.ph);
  };
  const headOf = (f, i, t) => {
    const w1 = tPass[i], w2 = CONFIG.petal.wave2 + (1 - clamp((f.depth + 60) / 120)) * 0.45;
    return 1 - 0.62 * sm((t - w1) / 0.30) - 0.38 * sm((t - w2) / 0.45);
  };
  const budOf = (f, t) => { const w2 = CONFIG.petal.wave2 + (1 - clamp((f.depth + 60) / 120)) * 0.45;
    return 0.9 * sm((t - w2 - 0.1) / 0.5); };

  const off = document.createElement('canvas'); off.width = W; off.height = H;
  const octx = off.getContext('2d');
  const band = (list, a, t) => {
    if (!list.length) return;
    octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, W, H);
    for (const fl of list) drawFlower(octx, fl, iso, u, { head: headOf(fl, fl.idx, t), bud: budOf(fl, t), sway: swayOf(fl, t) });
    ctx.save(); ctx.globalAlpha = a; ctx.drawImage(off, 0, 0); ctx.restore();
  };

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });

    ring.forEach((b, i) => band(b.far, GARDEN.outerAlpha[i], t));
    drawPetalList(petalsFar, t);
    for (const fl of inner) drawFlower(ctx, fl, iso, u, { head: headOf(fl, fl.idx, t), bud: budOf(fl, t), sway: swayOf(fl, t) });
    ring.forEach((b, i) => band(b.near, GARDEN.outerAlpha[i], t));
    drawPetalList(petalsNear, t);
    drawButterfly(t);

    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }
  return { render };
}
