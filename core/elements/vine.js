// 爬山虎 —— 藤蔓沿单根肋骨细细地缠上去，最后长满整个胸廓
//
// 不再是「绕整个胸腔的大圈」，而是让藤贴着**一根肋骨**打螺旋：
// 取肋骨的骨头中心线，沿它走一段弧长，在每个采样点上绕该点的切线转圈，
// 半径只比肋骨本身粗一点，所以看起来是「缠在骨头上」而不是「套在胸廓外」。
// 每条藤缠哪根肋骨、缠多长一段、圈距多密、从哪头开始，全部随机 —— 有疏有密。
// 竖向的连续性靠两条「沿脊柱往上爬」的长藤，把下面几段串起来。
//
// 只做 Canvas 2D 平涂：藤是「深色描边 + 亮色内芯」两笔，叶是纯色填充 + 深色描边。
import { clamp, lerp, ss, backOut, rng, TAU } from '../../core/math.js';
import { fromBody, toUV } from './boneframe.js';

export const VINE_CONF = {
  // ── 大螺旋：主茎 ──
  big: 2,               // 条数（一左旋一右旋）
  bigPitch: [25, 33],   // 每圈上升的世界高度（整高 ≈ 43，所以约 1.3–1.7 圈）
  bigPad: 1.15,         // 离胸廓表面的间隙（体坐标）
  bigW: 0.62, bigLeaf: 2.55, bigGap: 26,

  // ── 中螺旋：分支，沿一根肋骨缠并向上漂 ──
  mid: 7,
  midR: [3.4, 5.2], midPitch: [7.5, 11.5],
  midDrift: [3.0, 7.5], // 一路向上漂多少（约 1–2 根肋骨）
  midSeg: [0.45, 0.85],
  midW: 0.50, midLeaf: 2.30, midGap: 23,

  // ── 小螺旋：单根肋骨的细圈 ──
  smallMax: 2,          // 每根肋骨最多几条（随机 0–2）
  smallR: [1.9, 3.0], smallPitch: [3.8, 7.4],
  smallSeg: [0.14, 0.30], smallSegVar: [0.18, 0.55],
  smallW: 0.40, smallLeaf: 2.15, smallGap: 18,

  drop: 7,              // 底部垂下来的短梢条数
  dropLen: [3.0, 7.5],  // 垂下来的长度（世界单位）
  dropW: 0.38, dropLeaf: 1.95, dropGap: 15,

  cartChance: 0.22,     // 缠在肋软骨上的概率
  step: 0.30,           // 沿线采样步长（世界单位）
  fill: 1000,           // 「长满」阶段在骨面上补的叶数
  fillGap: 5.8,         // 补叶的最小屏幕间距
  t0: 1.90,             // 第一条藤开始爬的时刻
  fill0: 4.60,          // 补叶开始
  fillSpan: 2.60,       // 补叶从下往上填满的时长
};

// 常春藤叶：三裂，尖端朝 -y，叶柄在 +y。整体跨度 ≈ 1 单位。
const LEAF = new Path2D(
  'M0 -0.72C0.09 -0.46 0.30 -0.26 0.62 -0.14C0.46 -0.02 0.32 0.10 0.24 0.22'
  + 'C0.20 0.26 0.12 0.30 0.07 0.27C0.03 0.31 -0.03 0.31 -0.07 0.27'
  + 'C-0.12 0.30 -0.20 0.26 -0.24 0.22C-0.32 0.10 -0.46 -0.02 -0.62 -0.14'
  + 'C-0.30 -0.26 -0.09 -0.46 0 -0.72Z');

const GREENS = [
  { fill: '#3BB273', line: '#116B3C' },
  { fill: '#2C9A60', line: '#0E5C33' },
  { fill: '#45C184', line: '#137445' },
];
const STEM_DARK = '#08361F', STEM_LIGHT = '#1E7C46';

const CAM = [0.577, 0.577, 0.577];

// ── 向量小工具 ──
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// 折线的累计弧长
function arcTable(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  return cum;
}

// 在弧长 d 处取点与切线
function sampleAt(pts, cum, d) {
  d = clamp(d, 0, cum[cum.length - 1]);
  let i = 1;
  while (i < cum.length - 1 && cum[i] < d) i++;
  const seg = Math.max(1e-9, cum[i] - cum[i - 1]);
  const k = (d - cum[i - 1]) / seg;
  const A = pts[i - 1], B = pts[i];
  return {
    p: [lerp(A[0], B[0], k), lerp(A[1], B[1], k), lerp(A[2], B[2], k)],
    T: nrm([B[0] - A[0], B[1] - A[1], B[2] - A[2]]),
  };
}

// 沿折线的一段绕圈：返回绕好的世界坐标点，以及每个点对应的骨上参考点
function coil(pts, { s0, s1, pitch, r, phase, dir, step, drift = 0 }) {
  const cum = arcTable(pts), L = cum[cum.length - 1];
  const a = s0 * L, b = s1 * L;
  const n = Math.max(3, Math.ceil((b - a) / step));
  const out = [], ref = [];
  for (let k = 0; k <= n; k++) {
    const d = lerp(a, b, k / n), kk = k / n;
    const { p, T } = sampleAt(pts, cum, d);
    if (drift) p[1] += drift * kk;              // 沿着弧长慢慢往上漂，跨过肋骨之间的缝
    let B = crs(T, [0, 1, 0]);
    if (Math.hypot(B[0], B[1], B[2]) < 1e-5) B = crs(T, [1, 0, 0]);
    B = nrm(B);
    const N = nrm(crs(B, T));
    // 两端稍微收一点，藤看起来是从骨头里钻出来、又钻回去
    const rad = r * lerp(0.55, 1, ss(clamp(kk / 0.10))) * lerp(1, 0.55, ss(clamp((kk - 0.88) / 0.12)));
    const phi = phase + dir * ((d - a) / pitch) * TAU;
    const c = Math.cos(phi) * rad, sn = Math.sin(phi) * rad;
    out.push([p[0] + c * B[0] + sn * N[0], p[1] + c * B[1] + sn * N[1], p[2] + c * B[2] + sn * N[2]]);
    ref.push(p);
  }
  return { pts: out, ref };
}

// ── 胸廓每个高度上的横截面外轮廓（大螺旋贴着它走）──
export function buildHull(groups, N = 48) {
  let lo = Infinity, hi = -Infinity;
  for (const g of groups) for (const t of g.tris) for (const p of t) {
    if (p[1] < lo) lo = p[1];
    if (p[1] > hi) hi = p[1];
  }
  const span = Math.max(1e-6, hi - lo);
  const bins = Array.from({ length: N }, () => ({ umax: -1, vmin: Infinity, vmax: -Infinity }));
  for (const g of groups) {
    if (g.name !== 'rib' && g.name !== 'cartilage') continue;
    for (const t of g.tris) for (const p of t) {
      const [uu, vv] = toUV(p[0], p[2]);
      const b = clamp(Math.floor(((p[1] - lo) / span) * N), 0, N - 1);
      const B = bins[b];
      if (Math.abs(uu) > B.umax) B.umax = Math.abs(uu);
      if (vv < B.vmin) B.vmin = vv;
      if (vv > B.vmax) B.vmax = vv;
    }
  }
  for (let i = 0; i < N; i++) if (bins[i].umax < 0 && i > 0) bins[i] = { ...bins[i - 1] };
  for (let i = N - 1; i >= 0; i--) if (bins[i].umax < 0) bins[i] = { ...bins[Math.min(N - 1, i + 1)] };
  const widen = a => a.map((_, i) => Math.max(a[Math.max(0, i - 1)], a[i], a[Math.min(a.length - 1, i + 1)]));
  const blur = a => a.map((_, i) => (a[Math.max(0, i - 1)] + a[i] * 2 + a[Math.min(a.length - 1, i + 1)]) / 4);
  const U = blur(blur(widen(bins.map(b => b.umax))));
  const VC = blur(bins.map(b => (b.vmin + b.vmax) / 2));
  const VD = blur(widen(bins.map(b => (b.vmax - b.vmin) / 2)));
  const at = (a, y) => {
    const q = clamp((y - lo) / span) * (N - 1), i = Math.min(N - 2, Math.floor(q));
    return lerp(a[i], a[i + 1], q - i);
  };
  return { U: y => at(U, y), VC: y => at(VC, y), VD: y => at(VD, y) };
}

// ── 画一片叶（len = 屏幕像素长度）──
function drawLeaf(c, x, y, len, ang, flip, tone, alpha) {
  if (alpha <= 0.004 || len < 0.6) return;
  c.save();
  c.globalAlpha = alpha;
  c.translate(x, y); c.rotate(ang);
  c.scale(len * 0.80 * (flip < 0 ? -1 : 1), len);
  c.lineJoin = 'round';
  c.strokeStyle = tone.line; c.lineWidth = 0.09; c.stroke(LEAF);
  c.fillStyle = tone.fill; c.fill(LEAF);
  c.beginPath(); c.moveTo(0, 0.28); c.lineTo(0, -0.66); c.lineWidth = 0.055; c.stroke();
  c.restore();
  c.globalAlpha = 1;
}

export function createVines({ groups, iso, u, lines, seed = 319, conf = {} }) {
  const C = { ...VINE_CONF, ...conf };
  const R = rng(seed);
  let yTop = -Infinity, yBot = Infinity;
  for (const l of lines) for (const q of [...l.pts, ...l.cart]) {
    if (q[1] > yTop) yTop = q[1];
    if (q[1] < yBot) yBot = q[1];
  }

  // ══ 每条藤：一段世界坐标折线 ══
  const raw = [];   // { world, ref, y, kind }

  // ── 大螺旋：主茎。绕整个胸廓，慢、疏、圈大 ──
  {
    const hull = buildHull(groups);
    for (let k = 0; k < C.big; k++) {
      const pitch = lerp(C.bigPitch[0], C.bigPitch[1], C.big > 1 ? k / (C.big - 1) : 0);
      const dir = k % 2 ? -1 : 1;
      const phase = k * Math.PI + (R() - 0.5) * 0.7;
      const world = [], ref = [];
      const M = 300;
      for (let i = 0; i <= M; i++) {
        const s = i / M, yy = lerp(yBot - 0.4, yTop - 5.5, s);
        const th = phase + dir * TAU * (yy - yBot) / pitch;
        const wob = 1 + 0.055 * Math.sin(s * 5.2 + phase * 1.7);   // 贴着轮廓轻微起伏
        const U = Math.max(6.5, hull.U(yy) + C.bigPad) * wob;
        const VD = Math.max(6.0, hull.VD(yy) + C.bigPad) * wob;
        const VC = hull.VC(yy);
        const [X, Y, Z] = fromBody(U * Math.cos(th), yy, VC + VD * Math.sin(th));
        world.push([X, Y, Z]);
        ref.push(fromBody(0, yy, VC));          // 参考点是同高度的体轴 → 前后判定
      }
      raw.push({ world, ref, y: (yBot + yTop) / 2, kind: 'big' });
    }
  }

  // ── 中螺旋：分支。沿一根肋骨缠，同时一路向上漂，跨过 1–2 根肋骨 ──
  {
    const pool = lines.filter(l => l.side > 0);
    for (let k = 0; k < C.mid; k++) {
      const line = pool[Math.floor(R() * pool.length)];
      const s0 = 0.06 + R() * 0.5;
      const s1 = Math.min(0.98, s0 + lerp(C.midSeg[0], C.midSeg[1], R()));
      if (s1 - s0 < 0.15) continue;
      const c = coil(line.pts, {
        s0, s1,
        r: lerp(C.midR[0], C.midR[1], R()),
        pitch: lerp(C.midPitch[0], C.midPitch[1], R()),
        drift: lerp(C.midDrift[0], C.midDrift[1], R()) * (R() < 0.5 ? 1 : -1),
        phase: R() * TAU, dir: R() < 0.5 ? 1 : -1, step: C.step,
      });
      let sy = 0;
      for (const q of c.ref) sy += q[1];
      raw.push({ world: c.pts, ref: c.ref, y: sy / c.ref.length, kind: 'mid' });
    }
  }

  // ── 小螺旋：单根肋骨上的细圈，只做纹理 ──
  for (const line of lines) {
    // 越靠上越稀：底部几乎每根都缠，顶部大半留白
    let ly = 0;
    for (const q2 of line.pts) ly += q2[1];
    const hk = clamp((ly / line.pts.length - yBot) / Math.max(1e-3, yTop - yBot));
    const q = R();
    const n = q < 0.07 + 0.28 * hk ? 0 : q < 0.55 + 0.22 * hk ? 1 : C.smallMax;
    for (let k = 0; k < n; k++) {
      const useCart = R() < C.cartChance;
      const path = useCart ? line.cart : line.pts;
      const s0 = useCart ? 0.05 + R() * 0.35 : 0.04 + R() * 0.62;
      const s1 = Math.min(0.99, s0 + lerp(C.smallSeg[0], C.smallSeg[1], R()) + R() * lerp(C.smallSegVar[0], C.smallSegVar[1], R()));
      if (s1 - s0 < 0.06) continue;
      const c = coil(path, {
        s0, s1,
        r: lerp(C.smallR[0], C.smallR[1], R()) * (useCart ? 0.78 : 1),
        pitch: lerp(C.smallPitch[0], C.smallPitch[1], R()),
        phase: R() * TAU, dir: R() < 0.5 ? 1 : -1, step: C.step,
      });
      let sy = 0;
      for (const q2 of c.ref) sy += q2[1];
      raw.push({ world: c.pts, ref: c.ref, y: sy / c.ref.length, kind: 'small' });
    }
  }

  // ── 垂枝：挂在最下面几根肋骨上、往下垂的短梢 ──
  {
    const low = lines.filter(l => l.rib >= 8);
    const pick = [];
    for (const l of low) pick.push(l);
    for (let k = 0; k < C.drop && pick.length; k++) {
      const line = pick[Math.floor(R() * pick.length)];
      const pts = line.pts;
      const k0 = Math.min(pts.length - 1, Math.floor(pts.length * (0.45 + R() * 0.5)));
      const a = pts[k0];
      const n = 9 + Math.floor(R() * 7);
      const len = lerp(C.dropLen[0], C.dropLen[1], R());
      const sway = (R() - 0.5) * 3.2;          // 稍微朝外/朝里摆
      const world = [], ref = [];
      for (let i = 0; i <= n; i++) {
        const t2 = i / n;
        world.push([
          a[0] + sway * t2 * t2,
          a[1] - len * t2 * t2,                 // 越往下越陡 → 自然的下垂
          a[2] + (R() - 0.5) * 0.06,
        ]);
        ref.push(a);
      }
      raw.push({ world, ref, y: a[1], kind: 'drop' });
    }
  }

  // ══ 转屏幕 + 弧长 + 叶 ══
  const KP = {
    big: { w: C.bigW, leaf: C.bigLeaf, gap: C.bigGap, fan: 3, stem: C.bigStem, tone: C.bigTone },
    mid: { w: C.midW, leaf: C.midLeaf, gap: C.midGap, fan: 3, stem: C.midStem, tone: C.midTone },
    small: { w: C.smallW, leaf: C.smallLeaf, gap: C.smallGap, fan: 2, stem: C.smallStem, tone: C.smallTone },
    drop: { w: C.dropW, leaf: C.dropLeaf, gap: C.dropGap, fan: 2, stem: C.dropStem, tone: C.dropTone },
  };
  const vines = [];
  for (const it of raw) {
    const kp = KP[it.kind];
    const screen = [];
    for (let i = 0; i < it.world.length; i++) {
      const [X, Y, Z] = it.world[i], rf = it.ref[Math.min(i, it.ref.length - 1)];
      const [sx, sy, d] = iso(X, Y, Z);
      screen.push({ x: sx, y: sy, back: d < rf[0] + rf[2] });
    }
    const cum = [0];
    for (let i = 1; i < screen.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(screen[i].x - screen[i - 1].x, screen[i].y - screen[i - 1].y));
    }
    const total = cum[cum.length - 1] || 1;

    // ── 叶：沿藤等距、左右交替 ──
    const leaves = [];
    {
      let next = kp.gap * (0.35 + R() * 0.7), side = R() < 0.5 ? 1 : -1;
      for (let k = 1; k < screen.length; k++) {
        if (cum[k] < next) continue;
        const a = screen[k - 1], b = screen[k];
        const tang = Math.atan2(b.y - a.y, b.x - a.x);
        const base = tang + Math.PI / 2 + (0.95 + R() * 0.55) * side;
        const back = a.back && b.back;
        // 同一个叶位散出 2–3 片，角度略微张开 → 一簇叶
        const fan = kp.fan + (R() < 0.35 ? 1 : 0);
        for (let j = 0; j < fan; j++) {
          const off = (j - (fan - 1) / 2) * (0.40 + R() * 0.22) + (R() - 0.5) * 0.12;
          leaves.push({
            x: (a.x + b.x) / 2 + (R() - 0.5) * 3, y: (a.y + b.y) / 2 + (R() - 0.5) * 3,
            ang: base + off,
            len: u * kp.leaf * (0.66 + R() * 0.52),
            tone: GREENS[Math.floor(R() * GREENS.length)],
            flip: side * (R() < 0.75 ? 1 : -1),
            back,
            phase: R() * TAU, s: cum[k] / total,
          });
        }
        side = -side;
        next += kp.gap * (0.7 + R() * 0.65);
      }
    }
    vines.push({
      pts: screen, cum, total, leaves, y: it.y, kind: it.kind, w: kp.w * u,
      stem: kp.stem || [STEM_DARK, STEM_LIGHT],
      tone: kp.tone || GREENS,
    });
  }

  // ══ 生长顺序：大螺旋先起（主茎），中螺旋跟上，小螺旋最后补 ──
  {
    const of = k => vines.filter(v => v.kind === k).sort((a, b) => a.y - b.y);
    const big = of('big'), mid = of('mid'), small = of('small'), drop = of('drop');
    big.forEach((v, i) => { v.t0 = C.t0 + i * 0.4; v.dur = 3.3 + R() * 0.6; });
    mid.forEach((v, i) => {
      const k = mid.length > 1 ? i / (mid.length - 1) : 0;
      v.t0 = C.t0 + 0.55 + 1.45 * k + R() * 0.25; v.dur = 1.15 + R() * 0.5;
    });
    small.forEach((v, i) => {
      const k = small.length > 1 ? i / (small.length - 1) : 0;
      v.t0 = C.t0 + 0.85 + 2.0 * k + R() * 0.3; v.dur = 0.8 + R() * 0.45;
    });
    // 垂枝：等上面爬得差不多了再从底部垂下来
    drop.forEach((v, i) => { v.t0 = C.t0 + 1.5 + R() * 1.6; v.dur = 0.9 + R() * 0.5; });
  }

  // ══ 「长满」：骨面上补叶 ══
  const filler = [];
  {
    const faces = [];
    let sum = 0, cx = 0, cy = 0, cz = 0, n = 0;
    for (const g of groups) for (const t of g.tris) for (const p of t) { cx += p[0]; cy += p[1]; cz += p[2]; n++; }
    cx /= n; cy /= n; cz /= n;
    for (const g of groups) {
      if (g.name !== 'rib' && g.name !== 'cartilage') continue;
      for (const [A, B, Cc] of g.tris) {
        const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
        const e2 = [Cc[0] - A[0], Cc[1] - A[1], Cc[2] - A[2]];
        let nn = crs(e1, e2);
        const l = Math.hypot(nn[0], nn[1], nn[2]);
        if (l < 1e-9) continue;
        nn = [nn[0] / l, nn[1] / l, nn[2] / l];
        const mx = (A[0] + B[0] + Cc[0]) / 3, my = (A[1] + B[1] + Cc[1]) / 3, mz = (A[2] + B[2] + Cc[2]) / 3;
        if (nn[0] * (mx - cx) + nn[1] * (my - cy) + nn[2] * (mz - cz) < 0) nn = [-nn[0], -nn[1], -nn[2]];
        if (nn[0] * CAM[0] + nn[1] * CAM[1] + nn[2] * CAM[2] <= 0.02) continue;   // 背面撒了也会被挡住
        sum += l / 2;
        faces.push({ A, B: B, Cc, n: nn, acc: sum });
      }
    }
    const pick = () => {
      const r = R() * sum;
      let lo = 0, hi = faces.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (faces[m].acc < r) lo = m + 1; else hi = m; }
      return faces[lo];
    };
    const CELL = C.fillGap, cells = new Map();
    const tooNear = (x, y) => {
      const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
        for (const q of cells.get(`${gx + i},${gy + j}`) || []) if ((q.x - x) ** 2 + (q.y - y) ** 2 < CELL * CELL) return true;
      return false;
    };
    for (let tries = 0; tries < C.fill * 16 && filler.length < C.fill; tries++) {
      const f = pick();
      const a = R(), b = R();
      const w0 = 1 - Math.sqrt(a), w1 = Math.sqrt(a) * (1 - b), w2 = Math.sqrt(a) * b;
      const X = w0 * f.A[0] + w1 * f.B[0] + w2 * f.Cc[0];
      const Y = w0 * f.A[1] + w1 * f.B[1] + w2 * f.Cc[1];
      const Z = w0 * f.A[2] + w1 * f.B[2] + w2 * f.Cc[2];
      const [sx, sy] = iso(X, Y, Z);
      if (tooNear(sx, sy)) continue;
      const [sx2, sy2] = iso(X + f.n[0] * 0.8, Y + f.n[1] * 0.8, Z + f.n[2] * 0.8);
      const ang0 = Math.atan2(sy2 - sy, sx2 - sx);
      const tf = C.fill0 + C.fillSpan * clamp((Y - yBot) / Math.max(1e-3, yTop - yBot)) + R() * 0.42;
      const fan = 2 + (R() < 0.45 ? 1 : 0);
      const first = { x: sx, y: sy };
      for (let j = 0; j < fan; j++) {
        const q = {
          x: sx + (R() - 0.5) * 6, y: sy + (R() - 0.5) * 6,
          ang: ang0 + (j - (fan - 1) / 2) * (0.46 + R() * 0.24) + (R() - 0.5) * 0.2,
          len: u * C.smallLeaf * (0.60 + R() * 0.46),
          tone: GREENS[Math.floor(R() * GREENS.length)],
          flip: R() < 0.5 ? -1 : 1,
          back: false,
          t: tf + j * 0.05,
          phase: R() * TAU,
        };
        filler.push(q);
      }
      const key = `${Math.floor(sx / CELL)},${Math.floor(sy / CELL)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(first);
    }
  }


  function runsOf(arr) {
    const out = [];
    let cur = null;
    for (const p of arr) {
      if (!cur || cur.back !== p.back) { cur = { back: p.back, pts: [p] }; out.push(cur); }
      else cur.pts.push(p);
    }
    return out;
  }

  function draw(ctx, t, front) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';

    // ── 藤 ──
    for (const st of vines) {
      const g = ss(clamp((t - st.t0) / st.dur));
      if (g <= 0) continue;
      const L = g * st.total;
      const arr = [];
      let head = null;
      for (let k = 0; k < st.pts.length; k++) {
        if (st.cum[k] <= L) arr.push(st.pts[k]);
        else {
          const p0 = st.pts[k - 1], p1 = st.pts[k];
          const f = clamp((L - st.cum[k - 1]) / Math.max(1e-6, st.cum[k] - st.cum[k - 1]));
          head = { x: lerp(p0.x, p1.x, f), y: lerp(p0.y, p1.y, f), back: p1.back };
          arr.push(head);
          break;
        }
      }
      if (!arr.length) continue;
      if (arr.length < 2) arr.push({ ...arr[0] });

      for (const seg of runsOf(arr)) {
        if (seg.back === front) continue;
        if (seg.pts.length < 2) seg.pts.push({ ...seg.pts[0] });
        const n = seg.pts.length;
        // 分四段收细：根粗、梢细
        for (let b = 0; b < 4; b++) {
          const i0 = Math.floor((n - 1) * (b / 4)), i1 = Math.floor((n - 1) * ((b + 1) / 4));
          if (i1 <= i0) continue;
          const w = st.w * [1, 0.86, 0.70, 0.52][b];
          for (const pass of ['out', 'in']) {
            ctx.beginPath();
            ctx.moveTo(seg.pts[i0].x, seg.pts[i0].y);
            for (let k = i0 + 1; k <= i1; k++) ctx.lineTo(seg.pts[k].x, seg.pts[k].y);
            ctx.strokeStyle = pass === 'out' ? st.stem[0] : st.stem[1];
            ctx.lineWidth = pass === 'out' ? w + 1.8 : w;
            ctx.stroke();
          }
        }
      }
      // 顶端的小生长点
      if (head && head.back === front && g < 0.995 && arr.length > 1) {
        const p0 = arr[arr.length - 2];
        drawLeaf(ctx, head.x, head.y, st.w * 2.2,
          Math.atan2(head.y - p0.y, head.x - p0.x) - Math.PI / 2, 1, st.tone[st.tone.length - 1], 1);
      }

      // ── 叶片 ──
      for (const l of st.leaves) {
        const e = t - (st.t0 + st.dur * l.s * 0.95);
        if (e <= 0 || l.back === front) continue;
        const k = backOut(clamp(e / 0.34));
        const sway = 0.09 * Math.sin(t * 0.9 + l.phase) * clamp(e);
        drawLeaf(ctx, l.x, l.y, l.len * k, l.ang + sway, l.flip, l.tone, 1);
      }
    }

    // ── 补叶（长满）──
    for (const l of filler) {
      if (l.back === front) continue;
      const e = t - l.t;
      if (e <= 0) continue;
      const k = backOut(clamp(e / 0.42));
      const sway = 0.11 * Math.sin(t * 0.8 + l.phase) * clamp(e);
      drawLeaf(ctx, l.x, l.y, l.len * k, l.ang + sway, l.flip, l.tone, 1);
    }
  }

  return {
    draw,
    list: vines,
    stats: {
      vines: vines.length,
      leaves: vines.reduce((s, x) => s + x.leaves.length, 0) + filler.length,
    },
  };
}
