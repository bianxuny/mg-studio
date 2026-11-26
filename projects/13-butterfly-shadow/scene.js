// 蝶影 —— 画面层（草稿 v1）
// 与 12 的舞步完全一致，但去掉背景（白底，无莫尔纹、无波纹）。
// 一只蓝色花瓣蝴蝶在空中走「8」字；它身后跟着自己的投影 —— 不是第二只蝶，
// 而是一层柔化的墨色剪影：略微滞后、错开一点，透明度缓慢地忽隐忽现。
import { ACTS } from './timeline.js';
import { clamp, lerp, ss, TAU, DEG } from '../../core/math.js';
import { createIso } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { drawPetal } from '../../core/elements/petal.js';
import { CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';

const sm = x => ss(clamp(x));
const R2 = Math.SQRT1_2;
const DARK = { hi: "#141414", lo: "#050505" };     // 投影的黑

export const CONFIG = {
  pillScale: 0.95,
  wingspan: 0.4,
  el: 45,
  flapHz: [1.6, 2.6],
  wing: { mid: 30, amp: 28 },
  down: 0.6,
  // 舞步：与 12 完全一致
  dance: { A: 0.155, B: 0.72, rise: 0.06, roll: 0.13, scale: 1.95,
    amp: [[0.0, 0.30], [1.0, 0.62], [2.4, 1.00], [3.6, 0.52], [5.0, 0.95], [6.2, 0.6], [7.2, 0.18]],
    spin: [[0.0, 0.85], [2.2, 1.35], [4.2, 1.05], [5.4, 1.55], [7.2, 1.15]] },
  // 投影：只是略微滞后 + 一点点偏移（读作"投下来的影"，而不是另一只蝶）
  shadow: { lag: 0.04, dx: 3.5, dy: 3, rot: -3, sc: 1.04,
    soft: 3,                          // 柔化层数（多层错位叠画）
    alpha: [0.0, 0.58],              // 若隐若现的透明度上下限
    period: [1.7, 2.6],               // 隐现的两个慢周期（秒），叠加起来就不规律
  },
};

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const u = createIso(W, H).u, k = CONFIG.pillScale * u;
  const PILL_LEN = 2 * (CAPSULE.Lc / 2 + CAPSULE.r) * k;
  const el = CONFIG.el * DEG, cx = W / 2, A = ACTS, END = A.结束;
  const B = loadButterfly({ seed: 17, spacing: 18, drifters: 90, hues: 'blue', mirror: true }), F = bfPetals(B);
  const BF = { F, list: F.list, sc: (PILL_LEN * CONFIG.wingspan) / B.span };

  const RIGHT = [R2, 0, -R2], FWD = [0, 1, 0], UP = [R2, 0, R2];
  const wave = p => { const x = ((p / TAU) % 1 + 1) % 1, d = CONFIG.down;
    return x < d ? lerp(-1, 1, sm(x / d)) : lerp(1, -1, sm((x - d) / (1 - d))); };
  const key = (arr, t) => { if (t <= arr[0][0]) return arr[0][1];
    for (let i = 1; i < arr.length; i++) if (t <= arr[i][0]) return lerp(arr[i - 1][1], arr[i][1], sm((t - arr[i - 1][0]) / (arr[i][0] - arr[i - 1][0])));
    return arr[arr.length - 1][1]; };

  // ── 舞步：「8」字，半径呼吸，整体极缓慢上浮 ──
  const D = CONFIG.dance, CY0 = H * 0.50;
  const DT = 1 / 240, TH = [0], FORE = [0];
  for (let t = 0; t < END + 0.3; t += DT) TH.push(TH[TH.length - 1] + key(D.spin, t) * DT);
  const tab = (arr, t) => { const i = clamp(t / DT, 0, arr.length - 2), a = Math.floor(i); return lerp(arr[a], arr[a + 1], i - a); };

  const poseAt = t => {
    const th = tab(TH, t), a = key(D.amp, t);
    const A2 = W * D.A * a, B2 = A2 * D.B;
    return { x: cx + A2 * Math.sin(th), y: CY0 + B2 * Math.sin(2 * th + 0.65) - H * D.rise * clamp(t / END, 0, 1),
      th, a, rot: D.roll * Math.sin(th * 2 + 0.4) };
  };
  const speedOf = t => { const p = poseAt(t + 0.01), q = poseAt(t - 0.01); return Math.hypot(p.x - q.x, p.y - q.y) / 0.02; };
  for (let t = 0; t < END + 0.3; t += DT) {
    const hz = lerp(CONFIG.flapHz[0], CONFIG.flapHz[1], clamp(speedOf(t) / 420));
    FORE.push(FORE[FORE.length - 1] + TAU * hz * DT);
  }
  const flapAt = (t, ph) => clamp(CONFIG.wing.mid + CONFIG.wing.amp * wave(tab(FORE, t) + ph), 2, 82) * DEG;

  // ── 投影的位置：只是略微滞后 + 一点偏移 ──
  const SH = CONFIG.shadow;
  const shadowOf = t => { const p = poseAt(t - SH.lag); return { x: p.x + SH.dx * u, y: p.y + SH.dy * u, rot: p.rot + SH.rot * DEG }; };
  // 若隐若现：两个不互约的慢周期叠加，再收在 [lo, hi] 里
  const ghost = t => {
    const a = 0.5 + 0.5 * Math.sin((TAU * t) / SH.period[0] + 0.7);
    const b = 0.5 + 0.5 * Math.sin((TAU * t) / SH.period[1] + 2.3);
    return lerp(SH.alpha[0], SH.alpha[1], Math.pow(clamp(0.55 * a + 0.45 * b), 2.6));
  };

  // soft = 柔化层数：多层小幅错位叠画，代替 ctx.filter（全尺寸画布上 filter 会失效）
  function drawBF(x, y, sc, wingA, rot, dark, alpha, soft = 0) {
    const items = BF.list.map(it => { const q = bfPlace(it, BF.F.rootF, { alpha: wingA, right: RIGHT, fwd: FWD, up: UP, s: BF.sc * sc, el }, {});
      return { it, q }; }).sort((p, q) => p.q.depth - q.q.depth);
    const c = Math.cos(rot), sn = Math.sin(rot);
    const passes = soft > 0 ? soft : 1, aa = soft > 0 ? alpha * 0.55 : alpha;
    const OFF = [[0, 0], [1, -1], [-1, 1], [1.4, 1.2], [-1.4, -1.2], [0, 1.8], [1.8, 0]];
    for (let k = 0; k < passes; k++) {
      const [ox, oy] = OFF[k % OFF.length];
      for (const { it, q } of items) {
        const dx = q.sx * c - q.sy * sn, dy = q.sx * sn + q.sy * c;
        drawPetal(ctx, x + dx + ox, y + dy + oy, 46 * BF.sc * it.size * sc * (soft > 0 ? 1.22 : 1), q.ang + rot, q.flip, dark ? DARK : it.tone, it.alpha * aa);
      }
    }
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);

    const P0 = poseAt(t), S0 = shadowOf(t), sc = D.scale, a0 = sm((t - 0.15) / 0.8);
    // 投影：柔化、墨色、透明度缓慢起伏
    const ga = ghost(t);
    if (ga > 0.012) drawBF(S0.x, S0.y, sc * SH.sc, flapAt(t - SH.lag, 0), S0.rot, true, ga * a0, SH.soft);
    // 本体
    drawBF(P0.x, P0.y, sc, flapAt(t, 0), P0.rot, false, a0);
    ctx.globalAlpha = 1;
  }
  return { render };
}
