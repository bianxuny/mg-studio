// 蝴蝶飞升 —— 画面层
// 蝴蝶固定在画面正中（正对镜头、头朝上、翅膀由平展扇向镜头），笔直向上飞。
// 上升感完全来自「相对运动」：地面网格、环境花瓣、翅边飘落的花瓣、都向下流。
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
  cy: 0.5,                // 蝴蝶在画面中的纵向位置（0.5 = 正中）
  el: 25,                 // 相机仰角（°）：略带透视，翅膀扇起时有前后感
  speed: 38,              // 巡航时地面向下流动速度（世界单位 / 秒）
  endSpeed: 0.1,          // 收束结束时剩余速度（占巡航比例）
  flapHz: [1.6, 2.6, 1.2],// 起飞 → 巡航 → 收束 的振翅频率
  wing: { mid: 30, amp: 27 },   // 翅膀抬起角（°）：以 mid 为中心、振幅 amp
  bob: 2.4,               // 身体随振翅上下起伏（世界单位），下压时身体微微抬高
  shed: 260,              // 翅边飘落花瓣数量
  ambient: 36,            // 环境花瓣数量（很淡，视差流动）
  grid: 7,                // 网格间距（世界单位）
};

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.5 });
  const k = CONFIG.pillScale * u, PILL_LEN = 2 * (CAPSULE.Lc / 2 + CAPSULE.r) * k;
  const B = loadButterfly({ seed: 17, spacing: 18, drifters: 90, hues: 'blue' }), BF = bfPetals(B), list = BF.list;
  const s = (PILL_LEN * CONFIG.wingspan) / B.span, PETAL = 46 * s, el = CONFIG.el * DEG;
  const cx = W / 2, cy = H * CONFIG.cy, A = ACTS, END = A.结束;

  // ── 速度与位移（表驱动，逐帧确定性）：起飞渐快 → 巡航匀速 → 收束渐慢 ──
  const speedAt = t => CONFIG.speed * lerp(sm(t / 2.0), CONFIG.endSpeed, sm((t - A.收束) / (END - A.收束)));
  const DT = 1 / 240, Dt = [0], Ph = [0];
  const hz = t => lerp(lerp(CONFIG.flapHz[0], CONFIG.flapHz[1], sm((t - 0.3) / 1.7)), CONFIG.flapHz[2], sm((t - A.收束) / (END - A.收束)));
  for (let t = 0; t < END + 0.5; t += DT) { Dt.push(Dt[Dt.length - 1] + speedAt(t) * DT); Ph.push(Ph[Ph.length - 1] + TAU * hz(t) * DT); }
  const tab = (arr, t) => { const i = clamp(t / DT, 0, arr.length - 2), a = Math.floor(i); return lerp(arr[a], arr[a + 1], i - a); };
  const D = t => tab(Dt, t);                                                    // 累计向下流动的距离（世界单位）
  const fade = t => sm(t / 0.5);

  // ── 蝴蝶姿态：正对镜头，头朝上；翅膀由平展向镜头方向抬起（alpha）──
  const RIGHT = [R2, 0, -R2], FWD = [0, 1, 0], UP = [R2, 0, R2];
  const alphaAt = t => clamp(CONFIG.wing.mid + CONFIG.wing.amp * Math.sin(tab(Ph, t)), 2, 80) * DEG;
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
    shed.push({ ts, x0: cx + tmp.sx, y0: cy + bobAt(ts) + tmp.sy, vx: (tmp.sx > 0 ? 1 : -1) * (6 + RS() * 22) + (RS() - 0.5) * 8, life: 2.4 + RS() * 2.2, par: 0.85 + RS() * 0.15,
      tones: it.tone, size: PETAL * (1.1 + RS() * 0.6), spin: (RS() - 0.5) * 5, ph: RS() * TAU, a: 0.4 + RS() * 0.4 });
  }
  // ── 环境花瓣：很淡，不同视差速度向下流，循环穿过画面 ──
  const R3 = rng(9), SPAN = H + 240;
  const amb = Array.from({ length: CONFIG.ambient }, () => ({ x: R3() * W, y0: R3() * SPAN, par: 0.45 + R3() * 0.75, size: PETAL * (1.3 + R3() * 1.1), a: 0.28 + R3() * 0.32, ang: R3() * TAU, spin: (R3() - 0.5) * 2, fl: 0.6 + R3() * 1.4, ph: R3() * TAU, tones: PETAL_BLUES[Math.floor(R3() * PETAL_BLUES.length)] }));

  // ── 网格地面：整张向下平移；平移一个格子 = 图案原样重合，所以可无限循环 ──
  const STEP = CONFIG.grid, EXT = 150;
  function drawGrid(t) {
    const per = STEP * u, sh = (D(t) * u) % per;
    ctx.save(); ctx.lineWidth = Math.max(0.5, 0.2 * u); ctx.strokeStyle = rgba(P.grid, 0.6); ctx.beginPath();
    for (let i = -EXT; i <= EXT; i += STEP) for (const [a, b] of [[[i, -EXT], [i, EXT]], [[-EXT, i], [EXT, i]]]) {
      const [x0, y0] = iso(a[0], 0, a[1]), [x1, y1] = iso(b[0], 0, b[1]); ctx.moveTo(x0, y0 + sh); ctx.lineTo(x1, y1 + sh);
    }
    ctx.stroke();
    // 四周渐隐成白（中间实）
    ctx.translate(cx, cy); ctx.scale(1, 0.9);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, W * 0.62);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,0.92)');
    ctx.fillStyle = g; ctx.fillRect(-W, -H * 1.2, W * 2, H * 2.4);
    ctx.restore(); ctx.globalAlpha = 1;
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawGrid(t);

    const f = fade(t), dNow = D(t), by = bobAt(t);
    // 环境花瓣
    for (const p of amb) {
      const y = ((p.y0 + dNow * u * p.par) % SPAN) - 120;
      drawPetal(ctx, p.x + Math.sin(t * p.fl + p.ph) * 8, y, p.size, p.ang + p.spin * t, Math.cos(t * p.fl * 1.3 + p.ph), p.tones, p.a * f);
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
