// 蝴蝶飞升 —— 画面层
// 蝴蝶从画面底部飞到正中，之后在画面里不动，笔直向上飞。
// 上升感来自相对运动：翅边飘落的花瓣向下流，加速时流得更快。
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, inOut, TAU, DEG } from '../../core/math.js';
import { createIso } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { drawPetal } from '../../core/elements/petal.js';
import { CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';

const sm = x => ss(clamp(x));   // ⚠️ core 的 ss 不限制输入范围，本文件一律用 sm
const R2 = Math.SQRT1_2;

export const CONFIG = {
  pillScale: 0.95,        // 只用来换算蝴蝶尺寸：翼展 = 药丸长度（同 06/07）× 2/5
  wingspan: 0.4,
  cy: 0.5,                // 蝴蝶停在画面中的纵向位置（0.5 = 正中）
  el: 45,                 // 相机仰角（°）：从斜后上方看，扇翅时翅尖在屏幕上明显抬起
  speed: 38,              // 速度 = 1 时背景向下流动的速度（世界单位 / 秒）

  // 速度 = 底速 + 若干钟形加速包（高斯）：加速度连续，不会一顿一顿地起跳
  base: 0.85,                                   // 巡航底速（相对 speed）
  bumps: [[2.8, 0.95, 2.4], [6.1, 0.95, 0.5]],  // [中心秒, 宽度秒, 峰值]
  rise: 2.2,              // 蝴蝶从画面底部飞到正中所用时间（秒）

  flapHz: [1.7, 2.3, 2.9],// 振翅频率：起飞 → 巡航 → 冲刺（幅度比频率变化更明显，才像「用力扇」而不是「扇得急」）
  wing: { mid: 31, amp: 32 },   // 翅膀抬起角（°）：以 mid 为中心、振幅 amp
  flap: { up: 0.52, hold: 0.1 },  // 一个周期里：抬起占的比例 / 在最高处短暂停留（0.1 = 收翅滑翔的瞬间）
  bob: 2.0,               // 身体随振翅上下起伏（世界单位）
  shed: 820,              // 翅边飘落花瓣数量
};

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { u } = createIso(W, H);
  const k = CONFIG.pillScale * u, PILL_LEN = 2 * (CAPSULE.Lc / 2 + CAPSULE.r) * k;
  const B = loadButterfly({ seed: 17, spacing: 18, drifters: 90, hues: 'blue', mirror: true }), BF = bfPetals(B), list = BF.list;
  const s = (PILL_LEN * CONFIG.wingspan) / B.span, PETAL = 46 * s, el = CONFIG.el * DEG;
  const cx = W / 2, A = ACTS, END = A.结束;

  // ── 速度 / 位移 / 振翅相位（表驱动，逐帧确定性）──
  const vAt = t => {
    const base = CONFIG.base * sm((t - 0.1) / 1.6) * (1 - 0.45 * sm((t - 7.6) / 1.9));
    return CONFIG.bumps.reduce((v, [c, w, a]) => v + a * Math.exp(-(((t - c) / w) ** 2)), base);
  };
  const speedAt = t => CONFIG.speed * vAt(t);
  const hz = t => { const v = vAt(t); return lerp(lerp(CONFIG.flapHz[0], CONFIG.flapHz[1], clamp(v / 1.2)), CONFIG.flapHz[2], clamp((v - 1.2) / 1.8)); };
  const DT = 1 / 240, Dt = [0], Ph = [0];
  for (let t = 0; t < END + 0.5; t += DT) { Dt.push(Dt[Dt.length - 1] + speedAt(t) * DT); Ph.push(Ph[Ph.length - 1] + TAU * hz(t) * DT); }
  const tab = (arr, t) => { const i = clamp(t / DT, 0, arr.length - 2), a = Math.floor(i); return lerp(arr[a], arr[a + 1], i - a); };
  const D = t => tab(Dt, t);                                     // 累计向下流动的距离（世界单位）
  const rush = t => clamp((vAt(t) - 1.2) / 2.2);                 // 0…1：越快越大
  const cyAt = t => lerp(H * 1.12, H * CONFIG.cy, sm(t / CONFIG.rise));   // 从底部外飞上来 → 停在正中，之后不动

  // ── 振翅：抬得慢、压得快（不对称），每次扇动的幅度略有起伏，不是节拍器 ──
  const wave = p => {                                             // 相位 → -1..1（-1 = 翅压到最低，1 = 抬到最高）
    const x = ((p / TAU) % 1 + 1) % 1, { up, hold } = CONFIG.flap;
    if (x < up) return lerp(-1, 1, inOut(x / up));                // 抬：慢慢展开
    if (x < up + hold) return 1;                                  // 顶点短暂停留（滑翔的一瞬）
    return lerp(1, -1, inOut((x - up - hold) / (1 - up - hold))); // 压：有力度，但两端都是缓的
  };
  const wobble = t => 1 + 0.05 * Math.sin(t * 1.7 + 0.4) + 0.03 * Math.sin(t * 2.9 + 1.3);   // 幅度上的自然起伏
  const strokeAt = t => wave(tab(Ph, t));
  const alphaAt = t => clamp(CONFIG.wing.mid + CONFIG.wing.amp * (1 + 0.45 * rush(t)) * wobble(t) * strokeAt(t), 2, 80) * DEG;
  // 身体起伏：下压到底之后微微提起；往上爬升那一段起伏更大（一下一下蹬上去的感觉）
  const climb = t => 1 + 1.1 * (1 - sm((t - 0.6) / 1.8));
  const bobAt = t => -CONFIG.bob * u * climb(t) * (0.5 - 0.5 * strokeAt(t));

  // ── 蝴蝶姿态：正对镜头、头朝上；翅膀由平展向背后（镜头方向）抬起 ──
  const RIGHT = [R2, 0, -R2], FWD = [0, 1, 0], UP = [R2, 0, R2];
  const place = (it, t, out) => bfPlace(it, BF.rootF, { alpha: alphaAt(t), right: RIGHT, fwd: FWD, up: UP, s, el }, out);

  // ── 翅边飘落的花瓣：世界静止（相机上升 → 相对向下流）──
  const RS = rng(53), tmp = {}, shed = [];
  const edgeIdx = list.map((p, i) => i).filter(i => list[i].wing && (list[i].e < 0.45 || list[i].drift));
  for (let j = 0; j < CONFIG.shed; j++) {
    const ts = 0.35 + RS() * (END - 0.7), it = list[edgeIdx[Math.floor(RS() * edgeIdx.length)]]; place(it, ts, tmp);
    shed.push({ ts, x0: cx + tmp.sx, y0: cyAt(ts) + bobAt(ts) + tmp.sy, vx: (tmp.sx > 0 ? 1 : -1) * (6 + RS() * 20) + (RS() - 0.5) * 8,
      life: 2.8 + RS() * 2.6, par: 0.85 + RS() * 0.15, tones: it.tone, size: PETAL * (1.0 + RS() * 0.65),
      spin: (RS() - 0.5) * 5, ph: RS() * TAU, a: 0.55 + RS() * 0.4 });
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);

    const dNow = D(t), by = bobAt(t), cy = cyAt(t);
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
