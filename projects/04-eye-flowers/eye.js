// 抽象的单只人眼（带长睫毛）—— 由花瓣采样组成，睁眼度 lid（1 = 睁开，0 = 闭合）可连续变化，用于睁眼 / 眨眼动画
// 坐标系：x 向右（外眼角在右）、y 向下，眼眶宽 100，中心 (0, 0)
import { rng, gauss, clamp, lerp, ss, TAU } from '../../core/math.js';
import { petalTones } from '../../core/elements/petal.js';

export const EYE = { halfW: 50, up: 21, down: 11, tilt: 5, irisR: 15.5, irisCx: 3, irisCy: -1.5, pupilR: 6.3 };

// 杏仁形：内眼角（左）尖，外眼角（右）略上翘
const shp = u => Math.pow(Math.max(0, 1 - u * u), 0.9);
const y0 = u => -EYE.tilt * u;
const xOf = u => EYE.halfW * u;
export const yLow = u => y0(u) + EYE.down * shp(u);
const yUpOpen = u => y0(u) - EYE.up * shp(u);
const yUpClosed = u => y0(u) + EYE.down * 0.4 * shp(u);          // 闭眼时上眼睑是一条略下弯的弧线
export const yUp = (u, lid) => lerp(yUpClosed(u), yUpOpen(u), lid);
const slopeAng = (u, lid) => Math.atan2(yUp(u + 0.01, lid) - yUp(u - 0.01, lid), xOf(u + 0.01) - xOf(u - 0.01));

const COLORS = {
  lid: ['#0F62FE', '#0043CE'], crease: ['#4589FF', '#78A9FF'], low: ['#4589FF', '#0F62FE'], lash: ['#0043CE', '#0F62FE', '#002D9C'],
  irisIn: ['#0043CE', '#0F62FE'], irisMid: ['#0F62FE', '#4589FF'], irisOut: ['#4589FF', '#78A9FF'], green: ['#00CE70', '#00B260'],
  pupil: ['#002D9C', '#0043CE'], hl: ['#EDF5FF'], stray: ['#4589FF', '#78A9FF', '#A6C8FF'],
};

export function loadEye({ count = 2600, seed = 11 } = {}) {
  const r = rng(seed), pick = a => a[Math.floor(r() * a.length)], T = [];
  const add = (o) => T.push({ alpha: 1, size: 1, flip: 0.35 + r() * 0.65, ph: r() * TAU, z: r(), jit: (r() < 0.5 ? 1 : -1) * (0.25 + r() * 0.4), ...o, tone: petalTones(o.color) });
  const n = f => Math.max(1, Math.round(count * f));
  const uRand = (a = -1, b = 1) => { for (;;) { const u = lerp(a, b, r()); if (r() < 0.35 + 0.65 * shp(u)) return u; } };   // 中间密、两端疏

  // 上眼睑：较粗的一条带，眼睑上方的偏移略厚
  for (let i = 0; i < n(0.21); i++) add({ kind: 'lid', u: uRand(-0.99, 0.99), off: Math.abs(gauss(r)) * 1.5 + 0.1, color: pick(COLORS.lid), alpha: 0.7 + r() * 0.3, size: 1.2 });
  // 眼褶：眼睑上方一条更淡的弧线（抽象，不闭合）
  for (let i = 0; i < n(0.05); i++) add({ kind: 'crease', u: uRand(-0.6, 0.8), off: 7.5 + gauss(r) * 0.9, color: pick(COLORS.crease), alpha: 0.28 + r() * 0.3, size: 0.9 });
  // 下眼睑：细
  for (let i = 0; i < n(0.09); i++) add({ kind: 'low', u: uRand(-0.99, 0.99), off: Math.abs(gauss(r)) * 0.9, color: pick(COLORS.low), alpha: 0.55 + r() * 0.35, size: 0.9 });
  // 内眼角小点
  for (let i = 0; i < n(0.012); i++) add({ kind: 'fixed', fx: xOf(-0.93) + gauss(r) * 0.8, fy: y0(-0.93) + gauss(r) * 0.8 + 1, color: pick(COLORS.pupil), alpha: 0.8, size: 0.9, aim: r() * TAU });

  // 虹膜：放射状花瓣（环 + 少量绿色），被上眼睑遮住的部分随 lid 隐藏；瞳孔更深更密
  const iris = (frac, rMin, rMax, colorsFor, size, alphaFn) => {
    for (let i = 0; i < n(frac); i++) {
      const rad = lerp(rMin, rMax, Math.sqrt(r())), phi = r() * TAU;
      const fx = EYE.irisCx + Math.cos(phi) * rad, fy = EYE.irisCy + Math.sin(phi) * rad;
      const u = fx / EYE.halfW; if (Math.abs(u) > 0.98) { i--; continue; }
      if (fy > yLow(u) - 0.8 || fy < yUpOpen(u) - 0.4) { i--; continue; }       // 只在睁眼时的眼眶内
      add({ kind: 'fixed', fx, fy, aim: phi + Math.PI / 2, mask: true, color: colorsFor(rad), size, alpha: alphaFn(rad) });
    }
  };
  const k = rad => (rad - EYE.pupilR) / (EYE.irisR - EYE.pupilR);
  const irisColor = rad => (r() < 0.14 ? pick(COLORS.green) : pick(k(rad) < 0.35 ? COLORS.irisIn : k(rad) < 0.7 ? COLORS.irisMid : COLORS.irisOut));
  iris(0.3, EYE.pupilR * 0.95, EYE.irisR, irisColor, 1.15, rad => 0.55 + 0.4 * (1 - k(rad)));
  iris(0.12, 0, EYE.pupilR, () => pick(COLORS.pupil), 1.2, () => 0.85 + r() * 0.15);
  // 瞳孔高光
  for (let i = 0; i < n(0.012); i++) add({ kind: 'fixed', fx: EYE.irisCx - 4.2 + gauss(r) * 0.7, fy: EYE.irisCy - 4.6 + gauss(r) * 0.7, aim: r() * TAU, mask: true, color: '#EDF5FF', size: 0.7, alpha: 1 });

  // 上睫毛：长、向外上方扫、越靠外眼角越长；闭眼时垂下。每根睫毛由花瓣沿一条弯曲的线排布
  const LASH = 17;
  for (let l = 0; l < LASH; l++) {
    const kk = l / (LASH - 1), u = lerp(-0.55, 0.97, Math.pow(kk, 0.9));
    const len = 12 + 24 * Math.sin(Math.PI * clamp((u + 0.55) / 1.9, 0, 1)) + 8 * kk + gauss(r) * 1.2;
    const per = Math.max(9, Math.round(count * 0.3 / LASH));
    for (let i = 0; i < per; i++) add({ kind: 'lash', u, s: Math.pow(r(), 0.85), len, k: kk, color: pick(COLORS.lash), size: 1, alpha: 0.9, off: gauss(r) * 0.28 });
  }
  // 下睫毛：短而稀
  for (let l = 0; l < 7; l++) {
    const u = lerp(-0.2, 0.9, l / 6), len = 5.5 + r() * 3, per = Math.max(3, Math.round(count * 0.03 / 7));
    for (let i = 0; i < per; i++) add({ kind: 'lowlash', u, s: Math.pow(r(), 0.9), len, color: pick(COLORS.low), alpha: 0.55, size: 0.85, off: gauss(r) * 0.2 });
  }
  // 游离的零星花瓣
  for (let i = 0; i < n(0.035); i++) add({ kind: 'fixed', fx: gauss(r) * 38, fy: gauss(r) * 20 - 3, aim: r() * TAU, color: pick(COLORS.stray), size: 0.8 + r() * 0.4, alpha: 0.12 + r() * 0.22 });

  T.sort((a, b) => a.alpha - b.alpha);   // 淡的先画（在后面）
  // 包围盒（睁眼时）
  let x0 = Infinity, y0b = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const t of T) { const [x, y] = eyePos(t, 1); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0b = Math.min(y0b, y); y1 = Math.max(y1, y); }
  const bbox = [x0, y0b, x1, y1];
  return { targets: T, bbox, center: [(x0 + x1) / 2, (y0b + y1) / 2] };
}

// 某个花瓣在睁眼度 lid 时的位置 → [x, y, 朝向, 不透明度倍率, 大小倍率]
export function eyePos(t, lid) {
  switch (t.kind) {
    case 'lid': { const a = slopeAng(t.u, lid); return [xOf(t.u), yUp(t.u, lid) - t.off, a + Math.PI / 2 + t.jit, 1, 1]; }
    case 'crease': { const a = slopeAng(t.u, lid); return [xOf(t.u), yUp(t.u, lid) - t.off * (0.55 + 0.45 * lid), a + Math.PI / 2 + t.jit, 1, 1]; }
    case 'low': { const a = Math.atan2(yLow(t.u + 0.01) - yLow(t.u - 0.01), xOf(t.u + 0.01) - xOf(t.u - 0.01)); return [xOf(t.u), yLow(t.u) + t.off, a + Math.PI / 2 + t.jit, 1, 1]; }
    case 'fixed': {
      let am = 1;
      if (t.mask) { const u = t.fx / EYE.halfW; am = ss(clamp((t.fy - yUp(u, lid)) / 1.6 + 0.2)); }   // 在上眼睑线下方才可见
      return [t.fx, t.fy, t.aim, am, 1];
    }
    case 'lash': case 'lowlash': {
      const up = t.kind === 'lash', yb = up ? yUp(t.u, lid) - 0.6 : yLow(t.u) + 0.6, bx = xOf(t.u);
      // 方向（屏幕角，0 = 向右，-π/2 = 向上）：睁眼时向外上方扫，越靠外眼角越向外；闭眼时垂下
      const open = -Math.PI / 2 + lerp(-0.18, 0.62, up ? t.k : (t.u + 0.2) / 1.1), closed = Math.PI / 2 - lerp(-0.1, 0.8, up ? t.k : 0.5);
      const th = up ? lerp(closed, open, lid) : (Math.PI / 2 - 0.25 + 0.5 * (t.u - 0.35));
      const curl = up ? lerp(0.35, -0.3 - 0.25 * t.k, lid) : 0.2;   // 睁眼：睫毛尖向上卷翘（逆时针弯）
      const d0 = [Math.cos(th), Math.sin(th)], d1 = [Math.cos(th + curl), Math.sin(th + curl)];
      const cx = bx + d0[0] * t.len * 0.6, cy = yb + d0[1] * t.len * 0.6, px = cx + d1[0] * t.len * 0.5, py = cy + d1[1] * t.len * 0.5;
      const s = t.s, m = 1 - s;
      const x = m * m * bx + 2 * m * s * cx + s * s * px, y = m * m * yb + 2 * m * s * cy + s * s * py;
      const tx = 2 * m * (cx - bx) + 2 * s * (px - cx), ty = 2 * m * (cy - yb) + 2 * s * (py - cy);
      const nx = -ty, ny = tx, nl = Math.hypot(nx, ny) || 1, o = (t.off || 0);
      return [x + (nx / nl) * o, y + (ny / nl) * o, Math.atan2(ty, tx) + Math.PI / 2 + t.jit * 0.12, 1 - 0.35 * s, 1 - 0.45 * s];
    }
  }
  return [0, 0, 0, 0, 1];
}
