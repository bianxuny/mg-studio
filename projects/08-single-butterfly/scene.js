// 蝴蝶飞升 —— 画面层
// 蝴蝶从画面底部飞到正中，之后固定在正中，笔直向上飞。
// 上升感完全来自「相对运动」：环境花瓣、速度线、翅边飘落的花瓣、都向下流。
import { ACTS } from './timeline.js';
import { rng, gauss, clamp, lerp, ss, TAU, DEG, rgba } from '../../core/math.js';
import { createIso } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { drawPetal, PETAL_BLUES } from '../../core/elements/petal.js';
import { CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';

const sm = x => ss(clamp(x));   // ⚠️ core 的 ss 不限制输入范围，本文件一律用 sm
const R2 = Math.SQRT1_2;

export const CONFIG = {
  pillScale: 0.95,        // 只用来换算蝴蝶尺寸：翼展 = 药丸长度（同 06/07，pillScale 0.95）× 0.4
  wingspan: 0.4,
  cy: 0.5,                // 蝴蝶停在画面中的纵向位置（0.5 = 正中）
  el: 25,                 // 相机仰角（°）：略带透视，翅膀扇起时有前后感
  speed: 38,              // 速度 = 1 时，背景向下流动的速度（世界单位 / 秒）
  // 速度曲线（相对 speed）：每个关键点之间做缓入缓出 → 一次次「提速—回落」有节奏，最后一次冲刺最猛
  //  起飞渐快 → 小提速 → 中提速 → 回落 → 冲刺（3.4×）→ 缓缓收住
  keys: [[0, 0], [1.5, 0.8], [2.3, 0.8], [2.9, 1.25], [3.5, 0.85], [4.2, 0.85], [4.8, 1.5], [5.4, 0.9], [6.0, 0.9], [6.9, 3.4], [7.7, 3.4], [8.6, 0.7], [9.6, 0.08]],
  rise: 1.9,              // 蝴蝶从画面底部飞到正中所用时间（秒）
  push: 0.045,            // 冲刺时蝴蝶在画面里向上顶出的距离（占画面高度），回落后复位
  flapHz: [1.5, 2.5, 3.4],// 振翅频率：起飞 → 普通速度 → 冲刺
  wing: { mid: 30, amp: 27 },   // 翅膀抬起角（°）：以 mid 为中心、振幅 amp
  bob: 2.4,               // 身体随振翅上下起伏（世界单位）
  shed: 320,              // 翅边飘落花瓣数量
  ambient: 70,            // 环境花瓣数量（视差流动，是没有网格后最主要的运动参照）
  streaks: 44,            // 冲刺时出现的速度线
};

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { u } = createIso(W, H);
  const k = CONFIG.pillScale * u, PILL_LEN = 2 * (CAPSULE.Lc / 2 + CAPSULE.r) * k;
  const B = loadButterfly({ seed: 17, spacing: 18, drifters: 90, hues: 'blue' }), BF = bfPetals(B), list = BF.list;
  const s = (PILL_LEN * CONFIG.wingspan) / B.span, PETAL = 46 * s, el = CONFIG.el * DEG;
  const cx = W / 2, A = ACTS, END = A.结束;

  // ── 速度与位移（表驱动，逐帧确定性）──
  const KEYS = CONFIG.keys;
  const vAt = t => { if (t <= KEYS[0][0]) return KEYS[0][1]; for (let i = 1; i < KEYS.length; i++) if (t <= KEYS[i][0]) return lerp(KEYS[i - 1][1], KEYS[i][1], sm((t - KEYS[i - 1][0]) / (KEYS[i][0] - KEYS[i - 1][0]))); return KEYS[KEYS.length - 1][1]; };
  const speedAt = t => CONFIG.speed * vAt(t);
  const DT = 1 / 240, Dt = [0], Ph = [0];
  const hz = t => { const v = vAt(t); return lerp(lerp(CONFIG.flapHz[0], CONFIG.flapHz[1], clamp(v / 1.3)), CONFIG.flapHz[2], clamp((v - 1.3) / 1.7)); };
  for (let t = 0; t < END + 0.5; t += DT) { Dt.push(Dt[Dt.length - 1] + speedAt(t) * DT); Ph.push(Ph[Ph.length - 1] + TAU * hz(t) * DT); }
  const tab = (arr, t) => { const i = clamp(t / DT, 0, arr.length - 2), a = Math.floor(i); return lerp(arr[a], arr[a + 1], i - a); };
  const D = t => tab(Dt, t);                                                    // 累计向下流动的距离（世界单位）
  const rush = t => clamp((vAt(t) - 1.2) / 2.2);                                // 0…1：越快越大，用于顶出 / 速度线 / 扇翅幅度
  // 蝴蝶的屏幕纵坐标：从画面底部外飞上来 → 停在正中；冲刺时向上顶出一点
  const cyAt = t => lerp(H * 1.1, H * CONFIG.cy, 1 - Math.pow(1 - clamp(t / CONFIG.rise), 3)) - H * CONFIG.push * rush(t);

  // ── 蝴蝶姿态：正对镜头，头朝上；翅膀由平展向镜头方向抬起（alpha）──
  const RIGHT = [R2, 0, -R2], FWD = [0, 1, 0], UP = [R2, 0, R2];
  const alphaAt = t => clamp(CONFIG.wing.mid + CONFIG.wing.amp * (1 + 0.25 * rush(t)) * Math.sin(tab(Ph, t)), 2, 80) * DEG;
  const bobAt = t => CONFIG.bob * u * Math.cos(tab(Ph, t)) * (0.4 + 0.6 * sm(t / 1.5));
  const tiltAt = t => 2.5 * DEG * Math.sin(t * 0.9);                            // 极轻微的左右摆（身体不转）
  const place = (it, t, out) => {
    bfPlace(it, BF.rootF, { alpha: alphaAt(t), right: RIGHT, fwd: FWD, up: UP, s, el }, out);
    const tl = tiltAt(t), c = Math.cos(tl), sn = Math.sin(tl), x = out.sx * c - out.sy * sn, y = out.sx * sn + out.sy * c;
    out.sx = x; out.sy = y; out.ang += tl; return out;
  };

  // ── 翅边飘落的花瓣：世界静止（相机上升 → 相对向下流）──
  const RS = rng(53), tmp = {}, shed = [];
  const edgeIdx = list.map((p, i) => i).filter(i => list[i].wing && (list[i].e < 0.45 || list[i].drift));
  for (let j = 0; j < CONFIG.shed; j++) {
    const ts = 0.4 + RS() * (END - 0.8), it = list[edgeIdx[Math.floor(RS() * edgeIdx.length)]]; place(it, ts, tmp);
    shed.push({ ts, x0: cx + tmp.sx, y0: cyAt(ts) + bobAt(ts) + tmp.sy, vx: (tmp.sx > 0 ? 1 : -1) * (6 + RS() * 22) + (RS() - 0.5) * 8, life: 2.4 + RS() * 2.2, par: 0.85 + RS() * 0.15,
      tones: it.tone, size: PETAL * (1.1 + RS() * 0.6), spin: (RS() - 0.5) * 5, ph: RS() * TAU, a: 0.4 + RS() * 0.4 });
  }
  // ── 环境花瓣：很淡，不同视差速度向下流，循环穿过画面 ──
  const R3 = rng(9), SPAN = H + 240;
  const amb = Array.from({ length: CONFIG.ambient }, () => ({ x: R3() * W, y0: R3() * SPAN, par: 0.45 + R3() * 0.75, size: PETAL * (1.8 + R3() * 1.4), a: 0.35 + R3() * 0.35, ang: R3() * TAU, spin: (R3() - 0.5) * 2, fl: 0.6 + R3() * 1.4, ph: R3() * TAU, tones: PETAL_BLUES[Math.floor(R3() * PETAL_BLUES.length)] }));

  // ── 速度线：只在提速 / 冲刺时出现，细长、向下流 ──
  const R4 = rng(31), streaks = Array.from({ length: CONFIG.streaks }, () => { let x; do x = R4() * W; while (Math.abs(x - cx) < W * 0.07); return { x, y0: R4() * (H + 600), par: 0.9 + R4() * 0.9, len: 70 + R4() * 150, w: 0.8 + R4() * 1.2 }; });

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);

    const f = 1, dNow = D(t), by = bobAt(t), cy = cyAt(t), rs = rush(t) * 0.6 + clamp((vAt(t) - 0.9) / 1.0) * 0.25;
    // 环境花瓣
    for (const p of amb) {
      const y = ((p.y0 + dNow * u * p.par) % SPAN) - 120;
      drawPetal(ctx, p.x + Math.sin(t * p.fl + p.ph) * 8, y, p.size, p.ang + p.spin * t, Math.cos(t * p.fl * 1.3 + p.ph), p.tones, p.a * f);
    }
    // 速度线
    if (rs > 0.02) {
      ctx.lineCap = 'round';
      for (const q of streaks) {
        const y = ((q.y0 + dNow * u * q.par) % (H + 600)) - 300, L = q.len * (0.4 + vAt(t) * 0.5) * (u / 6.5);
        const g = ctx.createLinearGradient(0, y - L, 0, y); g.addColorStop(0, 'rgba(120,169,255,0)'); g.addColorStop(1, 'rgba(120,169,255,1)');
        ctx.strokeStyle = g; ctx.globalAlpha = rs * 0.55; ctx.lineWidth = q.w * (u / 6.5); ctx.beginPath(); ctx.moveTo(q.x, y - L); ctx.lineTo(q.x, y); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    // 翅边飘落花瓣
    for (const d of shed) {
      const age = t - d.ts; if (age <= 0 || age >= d.life) continue;
      const m = (1 - Math.exp(-age * 1.6)) / 1.6;
      drawPetal(ctx, d.x0 + d.vx * m + Math.sin(age * 3 + d.ph) * 3, d.y0 + (dNow - D(d.ts)) * u * d.par + 7 * age * age, d.size, d.spin * age + d.ph, Math.cos(age * 4 + d.ph), d.tones, d.a * Math.pow(1 - age / d.life, 1.2) * sm(age / 0.12));
    }
    // 蝴蝶：按深度由远到近
    const items = list.map(it => { const q = place(it, t, {}); return { it, q }; }).sort((a, b) => a.q.depth - b.q.depth);
    for (const { it, q } of items) drawPetal(ctx, cx + q.sx, cy + by + q.sy, PETAL * it.size, q.ang, q.flip, it.tone, it.alpha * f);
    ctx.globalAlpha = 1;
  }
  return { render };
}
