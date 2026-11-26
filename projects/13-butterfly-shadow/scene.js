// 蝶影 —— 画面层（草稿 v4）
// 以 12 的源文件为底：舞步、尺寸、扇翅、花瓣密度全部原样保留（去掉背景）。
// 黑色的是蓝色蝶的投影：多数时候贴附、若隐若现（约 4 秒浓一次）；
// 但它不守规矩 —— 会挣开本体自由飞一段（更黑、更急、更野），再落回成影。
// 蓝蝶与黑影都会突然冲刺。
import { ACTS } from './timeline.js';
import { clamp, lerp, ss, TAU, DEG } from '../../core/math.js';
import { createIso } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { drawPetal } from '../../core/elements/petal.js';
import { CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';

const sm = x => ss(clamp(x));
const R2 = Math.SQRT1_2;
const DARK = { hi: '#141414', lo: '#050505' };

export const CONFIG = {
  pillScale: 0.95,
  wingspan: 0.4,
  el: 45,
  flapHz: [1.6, 2.6],
  wing: { mid: 30, amp: 28 },
  down: 0.6,
  dance: { A: 0.155, B: 0.72, rise: 0.06, roll: 0.13, scale: 1.95,
    amp: [[0.0, 0.30], [1.0, 0.62], [2.4, 1.00], [3.6, 0.52], [5.0, 0.95], [6.2, 0.6], [7.2, 0.18]],
    spin: [[0.0, 0.85], [2.2, 1.35], [4.2, 1.05], [5.4, 1.55], [7.2, 1.15]] },
  // 突然的冲刺：沿飞行方向猛窜一下 [时刻, 宽度秒, 强度]
  dash: { px: 130, list: [[1.55, 0.13, 1.0], [3.05, 0.12, 1.25], [4.70, 0.13, 1.05], [6.05, 0.11, 1.5]] },
  shadow: {
    lag: 0.05, dx: 4, dy: 3, rot: -4,
    soft: 3, alpha: [0.0, 0.62], period: 4.0,
    free: { A: 0.135, B: 0.80, spin: 1.55, roll: 0.30, scale: 0.92, alpha: 0.9 },
    mode: [[0.0, 0], [1.6, 0], [2.3, 1], [4.30, 1], [4.95, 0], [6.10, 0], [6.70, 0.9], [7.6, 1]],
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
  const CX = W * 0.455, CY = H * 0.50;   // 与 12 的涡心同一点，舞步位置对齐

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

  // ── 突然的冲刺：沿当前飞行方向猛窜一下（只改位置，不改扇翅节奏）──
  const dashAt = t => CONFIG.dash.list.reduce((v, [c, w, a]) => v + a * Math.exp(-(((t - c) / w) ** 2)), 0);
  const poseD = t => {
    const b = poseAt(t), p0 = poseAt(t - 0.02), p1 = poseAt(t + 0.02);
    const dx = p1.x - p0.x, dy = p1.y - p0.y, dl = Math.hypot(dx, dy) || 1, g = dashAt(t) * CONFIG.dash.px;
    return { x: b.x + (dx / dl) * g, y: b.y + (dy / dl) * g, rot: b.rot + (dx / dl) * dashAt(t) * 0.10 };
  };

  // ── 影子自由飞的那一面：无理比例，永不重复 ──
  const FR = SH.free, DT2 = 1 / 240, TF = [0];
  for (let t = 0; t < END + 0.3; t += DT2) TF.push(TF[TF.length - 1] + FR.spin * (1 + dashAt(t) * 0.6) * DT2);
  const freeAt = t => {
    const i = clamp(t / DT2, 0, TF.length - 2), a0 = Math.floor(i), th = lerp(TF[a0], TF[a0 + 1], i - a0) + 1.3;
    const a = 0.55 + 0.45 * Math.sin(th * 0.37 + 0.4);
    const Ax = W * FR.A * a, By = Ax * FR.B;
    return { x: cx + Ax * Math.sin(th) + W * 0.018 * Math.sin(th * 2.7 + 1.2),
      y: CY - H * 0.02 + By * Math.sin(th * 2.31 + 1.15) - H * CONFIG.dance.rise * clamp(t / END, 0, 1),
      rot: FR.roll * Math.sin(th * 1.7) };
  };
  const mode = t => key(SH.mode, t);
  // 0…1 的隐现包络：约 4 秒一个周期，峰值在 1.6s / 5.6s
  const pulse = t => Math.pow(clamp(0.5 + 0.5 * Math.sin((TAU * t) / SH.period - Math.PI / 2 + 0.4)), 2.2);

  // 柔化层：同一只蝶画几遍、每遍错开一点（代替 ctx.filter）
  const POSS = [[0, 0], [2.2, -1.8], [-2.2, 1.8], [3.0, 2.4], [-3.0, -2.4]];
  function drawSoft(x, y, sc, wingA, rot, alpha, passes) {
    if (alpha <= 0.006) return;
    const aa = alpha / passes * 1.5;
    for (let i = 0; i < passes; i++) { const [ox, oy] = POSS[i % POSS.length]; drawBF(x + ox, y + oy, sc, wingA, rot, true, aa); }
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);

    const P0 = poseD(t), sc = CONFIG.dance.scale, a0 = sm((t - 0.15) / 0.8);
    const m = mode(t), ga = pulse(t), AT = shadowOf(t), FF = freeAt(t);

    // 1) 贴附的投影：柔、淡、若隐若现
    if ((1 - m) > 0.02 && ga > 0.01) drawSoft(AT.x, AT.y, sc * 1.02, flapAt(t - SH.lag, 0), AT.rot, SH.alpha[1] * ga * (1 - m) * a0, SH.soft);
    // 2) 自由飞的黑蝶：清楚、更黑
    if (m > 0.02) drawBF(FF.x, FF.y, FR.scale * sc, flapAt(t, 0.9), FF.rot, true, FR.alpha * (0.45 + 0.55 * ga) * m * a0);
    // 3) 本体（与 12 完全一致）
    drawBF(P0.x, P0.y, sc, flapAt(t, 0), P0.rot, false, a0);
    ctx.globalAlpha = 1;
  }
  return { render };
}
