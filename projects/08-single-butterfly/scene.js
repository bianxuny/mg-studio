// 蝴蝶飞升 —— 画面层
// 蝴蝶从画面底部飞到正中，之后在画面里一动不动，笔直向上飞。
// 上升感完全来自「相对运动」：环境花瓣和翅边飘落的花瓣都向下流；加速时它们流得更快。
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, TAU, DEG } from '../../core/math.js';
import { createIso } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { drawPetal, PETAL_BLUES } from '../../core/elements/petal.js';
import { CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';

const sm = x => ss(clamp(x));   // ⚠️ core 的 ss 不限制输入范围，本文件一律用 sm
const R2 = Math.SQRT1_2;

export const CONFIG = {
  pillScale: 0.95,        // 只用来换算蝴蝶尺寸：翼展 = 药丸长度（同 06/07）× 2/5
  wingspan: 0.4,
  cy: 0.5,                // 蝴蝶停在画面中的纵向位置（0.5 = 正中）
  el: 25,                 // 相机仰角（°）：略带透视，翅膀扇起时有前后感
  speed: 38,              // 速度 = 1 时背景向下流动的速度（世界单位 / 秒）

  // 速度 = 底速 + 若干钟形加速包（高斯）：加速度连续，不会一顿一顿地起跳
  // 第一个包最大、来得早（冲刺），后面补一次轻一点的推动，最后缓缓收住
  base: 0.85,                                   // 巡航底速（相对 speed）
  bumps: [[2.8, 0.95, 2.4], [6.1, 0.95, 0.5]],  // [中心秒, 宽度秒, 峰值]
  rise: 2.2,              // 蝴蝶从画面底部飞到正中所用时间（秒）

  flapHz: [1.5, 2.5, 3.3],// 振翅频率：起飞 → 巡航 → 冲刺
  wing: { mid: 30, amp: 27 },   // 翅膀抬起角（°）：以 mid 为中心、振幅 amp
  bob: 2.2,               // 身体随振翅上下起伏（世界单位）
  shed: 320,              // 翅边飘落花瓣数量
  ambient: 70,            // 环境花瓣数量（视差流动；没有网格后它们是最主要的运动参照）
};

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { u } = createIso(W, H);
  const k = CONFIG.pillScale * u, PILL_LEN = 2 * (CAPSULE.Lc / 2 + CAPSULE.r) * k;
  const B = loadButterfly({ seed: 17, spacing: 18, drifters: 90, hues: 'blue' }), BF = bfPetals(B), list = BF.list;
  const s = (PILL_LEN * CONFIG.wingspan) / B.span, PETAL = 46 * s, el = CONFIG.el * DEG;
  const cx = W / 2, A = ACTS, END = A.结束;

  // ── 速度 / 位移 / 振翅相位（表驱动，逐帧确定性）──
  const vAt = t => {
    const base = CONFIG.base * sm((t - 0.1) / 1.6) * (1 - 0.84 * sm((t - 7.9) / 1.6));
    return CONFIG.bumps.reduce((v, [c, w, a]) => v + a * Math.exp(-(((t - c) / w) ** 2)), base);
  };
  const speedAt = t => CONFIG.speed * vAt(t);
  const hz = t => { const v = vAt(t); return lerp(lerp(CONFIG.flapHz[0], CONFIG.flapHz[1], clamp(v / 1.2)), CONFIG.flapHz[2], clamp((v - 1.2) / 1.8)); };
  const DT = 1 / 240, Dt = [0], Ph = [0];
  for (let t = 0; t < END + 0.5; t += DT) { Dt.push(Dt[Dt.length - 1] + speedAt(t) * DT); Ph.push(Ph[Ph.length - 1] + TAU * hz(t) * DT); }
  const tab = (arr, t) => { const i = clamp(t / DT, 0, arr.length - 2), a = Math.floor(i); return lerp(arr[a], arr[a + 1], i - a); };
  const D = t => tab(Dt, t);                                     // 累计向下流动的距离（世界单位）
  const rush = t => clamp((vAt(t) - 1.2) / 2.2);                 // 0…1：越快越大，只用来加大扇翅幅度
  const cyAt = t => lerp(H * 1.12, H * CONFIG.cy, sm(t / CONFIG.rise));   // 从底部外飞上来 → 停在正中，之后不动

  // ── 蝴蝶姿态：正对镜头、头朝上；翅膀由平展向镜头方向抬起 ──
  const RIGHT = [R2, 0, -R2], FWD = [0, 1, 0], UP = [R2, 0, R2];
  const alphaAt = t => clamp(CONFIG.wing.mid + CONFIG.wing.amp * (1 + 0.22 * rush(t)) * Math.sin(tab(Ph, t)), 2, 80) * DEG;
  const bobAt = t => CONFIG.bob * u * Math.cos(tab(Ph, t)) * (0.35 + 0.65 * sm(t / 1.6));   // 翅下压时身体抬起
  const tiltAt = t => 2.2 * DEG * Math.sin(t * 0.9);                                          // 极轻的左右摆，身体不转
  const place = (it, t, out) => {
    bfPlace(it, BF.rootF, { alpha: alphaAt(t), right: RIGHT, fwd: FWD, up: UP, s, el }, out);
    const tl = tiltAt(t), c = Math.cos(tl), sn = Math.sin(tl), x = out.sx * c - out.sy * sn, y = out.sx * sn + out.sy * c;
    out.sx = x; out.sy = y; out.ang += tl; return out;
  };

  // ── 翅边飘落的花瓣：世界静止（相机上升 → 相对向下流）──
  const RS = rng(53), tmp = {}, shed = [];
  const edgeIdx = list.map((p, i) => i).filter(i => list[i].wing && (list[i].e < 0.45 || list[i].drift));
  for (let j = 0; j < CONFIG.shed; j++) {
    const ts = 0.35 + RS() * (END - 0.7), it = list[edgeIdx[Math.floor(RS() * edgeIdx.length)]]; place(it, ts, tmp);
    shed.push({ ts, x0: cx + tmp.sx, y0: cyAt(ts) + bobAt(ts) + tmp.sy, vx: (tmp.sx > 0 ? 1 : -1) * (6 + RS() * 20) + (RS() - 0.5) * 8,
      life: 2.4 + RS() * 2.2, par: 0.85 + RS() * 0.15, tones: it.tone, size: PETAL * (1.1 + RS() * 0.6),
      spin: (RS() - 0.5) * 5, ph: RS() * TAU, a: 0.4 + RS() * 0.4 });
  }
  // ── 环境花瓣：不同视差速度向下流，循环穿过画面 ──
  const R3 = rng(9), SPAN = H + 300;
  const amb = Array.from({ length: CONFIG.ambient }, () => ({ x: R3() * W, y0: R3() * SPAN, par: 0.45 + R3() * 0.75,
    size: PETAL * (1.8 + R3() * 1.4), a: 0.35 + R3() * 0.35, ang: R3() * TAU, spin: (R3() - 0.5) * 2, fl: 0.6 + R3() * 1.4,
    ph: R3() * TAU, tones: PETAL_BLUES[Math.floor(R3() * PETAL_BLUES.length)] }));

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);

    const dNow = D(t), by = bobAt(t), cy = cyAt(t);
    for (const p of amb) {                                        // 环境花瓣
      const y = ((p.y0 + dNow * u * p.par) % SPAN) - 150;
      drawPetal(ctx, p.x + Math.sin(t * p.fl + p.ph) * 8, y, p.size, p.ang + p.spin * t, Math.cos(t * p.fl * 1.3 + p.ph), p.tones, p.a);
    }
    for (const d of shed) {                                       // 翅边飘落花瓣
      const age = t - d.ts; if (age <= 0 || age >= d.life) continue;
      const m = (1 - Math.exp(-age * 1.6)) / 1.6;
      drawPetal(ctx, d.x0 + d.vx * m + Math.sin(age * 3 + d.ph) * 3, d.y0 + (dNow - D(d.ts)) * u * d.par + 7 * age * age,
        d.size, d.spin * age + d.ph, Math.cos(age * 4 + d.ph), d.tones, d.a * Math.pow(1 - age / d.life, 1.2) * sm(age / 0.12));
    }
    const items = list.map(it => { const q = place(it, t, {}); return { it, q }; }).sort((a, b) => a.q.depth - b.q.depth);
    for (const { it, q } of items) drawPetal(ctx, cx + q.sx, cy + by + q.sy, PETAL * it.size, q.ang, q.flip, it.tone, it.alpha);
    ctx.globalAlpha = 1;
  }
  return { render };
}
