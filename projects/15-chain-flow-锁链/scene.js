// ════════════════════════════════════════════════════════════════
//  锁链 · 10.0s · card 1080×1244 · 白底 · 无文字
//  v1 的链网回来了：十条铁链从画面下方升起来，交织成一圈一圈的网。
//  结尾改了：蝴蝶升到半空被追上，铁链收拢成一个球，把它网在里面。
//  链是环环相扣的 3D 环，方位固定、不旋转。
// ════════════════════════════════════════════════════════════════
import { rng, clamp, lerp, ss, TAU, DEG } from '../../core/math.js';
import { createIso } from '../../core/iso.js';
import { drawPetal } from '../../core/elements/petal.js';
import { CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';
import { makePathChain, drawLinks } from './chain.js';

const sm = x => ss(clamp(x));
const inOut = x => { const t = clamp(x); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

export const CONFIG = {
  bg: '#FFFFFF',
  color: { link: '#697077' },

  // ── 蝴蝶（同 09 / 14）──
  pillScale: 0.95, wingspan: 0.4, el: 45,
  flapHz: [2.0, 3.6], wing: { mid: 30, amp: 28 }, down: 0.6,
  shed: 220,
  // 蝴蝶：从底边加速升到球心，然后被网住、原地轻悬（y1 由球心自动算）
  fly: { t0: 0.25, tHit: 2.1, y0: 1.02, y1: 0.3, pow: 2.3 },  // 2.1s 撞上链网

  // ── 锁链网（v1 的形态）──
  chains: 8,
  linkFrac: 0.012,            // 环半径 / 画宽（≈13px）
  tube: 0.082,                // 线宽 / 环半径（≈2.1px，细一点，网才透气）
  gap: 1.58,                  // 环心距 / 环半径
  r0: 0.048,                  // 底部的半径（× 画宽）：太细时几条链会叠成一根黑柱
  rMax: 0.175,                // 球的半径（× 画宽）—— 大一点，蝴蝶才真的被裹住
  forkY: 0.74,                // 分叉点高度（× 画高）
  riseTo: 0.45,               // 球心高度（× 画高，从分叉点往上量）
  twist: 0.09,                // 拧的强度：每 px 高转多少相位，让链交织成网
  phi0: 40,                   // 第一条链的方位角（度）
  camEl: 22,                  // 相机仰角（度）
};

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const k = W / 1080;
  const C = CONFIG;
  const cx = W / 2, yFork = H * C.forkY;

  // ── 球的几何 ──
  const Rs = W * C.rMax;                    // 球半径 = 链张开到最大的半径
  const CYw = H * C.riseTo;                 // 球心的世界高度（以分叉点为 0）
  const ballScreenY = yFork - CYw;          // 球心在屏幕上的高度
  C.fly.y1 = (yFork - CYw * Math.cos(C.camEl * DEG)) / H;   // 蝴蝶停在球的投影中心

  // ── 蝴蝶 ──
  const u = createIso(W, H).u, pk = C.pillScale * u;
  const PILL_LEN = 2 * (CAPSULE.Lc / 2 + CAPSULE.r) * pk;
  const B = loadButterfly({ seed: 17, spacing: 18, drifters: 90, hues: 'purple', mirror: true }), BF = bfPetals(B), list = BF.list;
  const s = (PILL_LEN * C.wingspan) / B.span, PETAL = 46 * s, el = C.el * DEG;

  const FL = C.fly;
  // 一路加速往上冲（不减速）：y 随时间的 2.6 次方推进，越飞越快
  const yAt = t => {
    const x = clamp((t - FL.t0) / (FL.tHit - FL.t0));
    const y = FL.y0 + (FL.y1 - FL.y0) * Math.pow(x, FL.pow);
    // 被缠住之后：还想往上顶，冲不出去
    const strain = t > FL.tHit ? -Math.pow(Math.abs(Math.sin((t - FL.tHit) * 1.5)), 3) * 7 * k : 0;
    return y * H + strain;
  };
  const speedAt = t => Math.abs(yAt(t + 0.004) - yAt(t - 0.004)) / 0.008;

  const DT = 1 / 240, Ph = [0], END = 10.4;
  for (let t = 0; t < END; t += DT) Ph.push(Ph[Ph.length - 1] + TAU * lerp(C.flapHz[0], C.flapHz[1], clamp(speedAt(t) / 1500)) * DT);
  const tab = (arr, t) => { const i = clamp(t / DT, 0, arr.length - 2), a = Math.floor(i); return lerp(arr[a], arr[a + 1], i - a); };
  const flapWave = p => { const x = ((p / TAU) % 1 + 1) % 1, d = C.down;
    return x < d ? lerp(-1, 1, sm(x / d)) : lerp(1, -1, sm((x - d) / (1 - d))); };
  const alphaAt = t => clamp(C.wing.mid + C.wing.amp * (1 + 0.3 * clamp(speedAt(t) / 2000)) * flapWave(tab(Ph, t)), 2, 82) * DEG;
  const RIGHT = [Math.SQRT1_2, 0, -Math.SQRT1_2], FWD = [0, 1, 0], UP = [Math.SQRT1_2, 0, Math.SQRT1_2];
  const place = (it, t, out) => bfPlace(it, BF.rootF, { alpha: alphaAt(t), right: RIGHT, fwd: FWD, up: UP, s, el }, out);

  const RP = rng(53), tmp = {}, shed = [];
  const edgeIdx = list.map((p, i) => i).filter(i => list[i].wing && (list[i].e < 0.45 || list[i].drift));
  for (let j = 0; j < C.shed; j++) {
    const ts = 0.4 + RP() * 3.0;
    if (yAt(ts) < -40) continue;
    const it = list[edgeIdx[Math.floor(RP() * edgeIdx.length)]];
    place(it, ts, tmp);
    shed.push({ ts, x0: cx + tmp.sx, y0: yAt(ts) + tmp.sy, vx: (tmp.sx > 0 ? 1 : -1) * (10 + RP() * 30) + (RP() - 0.5) * 12,
      life: 2.0 + RP() * 2.0, tones: it.tone, size: PETAL * (0.95 + RP() * 0.6), spin: (RP() - 0.5) * 5, ph: RP() * TAU, a: 0.4 + RP() * 0.4 });
  }

  // ── 每条链：从四面八方飞向球，然后绕着球面缠 ──
  const r = rng(15);
  const linkR = W * C.linkFrac;
  const N = C.chains;
  // 斐波那契球面：把方向均匀铺满整个球（上下左右前后都有）
  // 四个角：屏幕方向 → 世界方向（screenY = -(y·cos el)，z = 0）
  const ce0 = Math.cos(C.camEl * DEG);
  const corners = [[-1, -0.92], [1, -0.92], [-1, 0.92], [1, 0.92]];
  const dirAt = j => {
    const [sx, sy] = corners[j % 4];
    let e = [sx, -sy / ce0, 0];
    const L = Math.hypot(e[0], e[1], e[2]);
    e = [e[0] / L, e[1] / L, e[2] / L];
    if (j >= 4) {                                   // 同一个角再来一条，绕球轴错开一点
      const a = 0.55 * (j % 2 ? 1 : -1), c = Math.cos(a), sn = Math.sin(a);
      e = [e[0] * c + e[2] * sn, e[1], -e[0] * sn + e[2] * c];
    }
    return e;
  };
  const chains = Array.from({ length: N }, (_, j) => {
    const e = dirAt(j);
    // 与 e 垂直的切向：链贴着球面绕的方向
    const ax = Math.abs(e[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const cr = [e[1] * ax[2] - e[2] * ax[1], e[2] * ax[0] - e[0] * ax[2], e[0] * ax[1] - e[1] * ax[0]];
    const cl = Math.hypot(cr[0], cr[1], cr[2]) || 1, T = [cr[0] / cl, cr[1] / cl, cr[2] / cl];
    const hand = j % 2 ? -1 : 1;
    const far = Rs + 560 * k;
    const pts = [];
    // 每条链负责一条经线，八条均匀铺开 → 合起来就是一颗球
    const phE = (j / N) * TAU + 0.25;
    const thStart = Math.PI * 0.80;                          // 入口在下半球的这一纬度
    const Ex = Math.sin(thStart) * Math.cos(phE), Ey = Math.cos(thStart), Ez = Math.sin(thStart) * Math.sin(phE);
    // ① 从自己那个角的方向飞进来，最后收到球面的入口
    for (let w = 0; w <= 0.30; w += 0.002) {
      const u = sm(w / 0.30), rr = lerp(far, Rs, u);
      const dx = lerp(e[0], Ex, u), dy = lerp(e[1], Ey, u), dz = lerp(e[2], Ez, u);
      const L2 = Math.hypot(dx, dy, dz) || 1;
      pts.push([dx / L2 * rr, CYw + dy / L2 * rr, dz / L2 * rr]);
    }
    // ② 沿自己的经线从下往上把球绕一遍（略斜，不呆板）
    for (let w = 0; w <= 1.0001; w += 0.002) {
      const th = lerp(thStart, Math.PI * 0.045, sm(w));
      const ph = phE + hand * 0.30 * Math.PI * w;
      pts.push([Rs * Math.sin(th) * Math.cos(ph), CYw + Rs * Math.cos(th), Rs * Math.sin(th) * Math.sin(ph)]);
    }
    return { links: makePathChain(pts, { R: linkR, gap: C.gap }), delay: 0.55 + (j % 4) * 0.09 + r() * 0.06 };
  });

  const camEl = C.camEl * DEG;

  function drawButterfly(t) {
    const cy = yAt(t);
    if (cy < -PETAL * 40 || cy > H + PETAL * 40) return;
    const vNow = speedAt(t), stretch = 1 + 0.10 * clamp((vNow - 900) / 1200);
    const items = list.map(it => ({ it, q: place(it, t, {}) })).sort((a, b) => a.q.depth - b.q.depth);
    const gh = clamp((vNow - 1100) / 900);
    if (gh > 0.02) for (const [dy, al] of [[52, 0.16], [108, 0.07]]) for (const { it, q } of items)
      drawPetal(ctx, cx + q.sx, cy + dy + q.sy * stretch, PETAL * it.size, q.ang, q.flip, it.tone, it.alpha * al * gh);
    for (const { it, q } of items) drawPetal(ctx, cx + q.sx, cy + q.sy * stretch, PETAL * it.size, q.ang, q.flip, it.tone, it.alpha);
    ctx.globalAlpha = 1;
  }
  function drawShed(t) {
    for (const d of shed) {
      const age = t - d.ts; if (age <= 0 || age >= d.life) continue;
      const m = (1 - Math.exp(-age * 1.5)) / 1.5;
      drawPetal(ctx, d.x0 + d.vx * m + Math.sin(age * 3 + d.ph) * 3, d.y0 + 46 * age + 26 * age * age,
        d.size, d.spin * age + d.ph, Math.cos(age * 4 + d.ph), d.tones, d.a * Math.pow(1 - age / d.life, 1.2) * sm(age / 0.15));
    }
    ctx.globalAlpha = 1;
  }

  // 生长：前段跟着蝴蝶升（0.9s 起），到球以后继续绕（到 7.6s 绕满）
  const DUR = 3.6;                                            // 每条链进场+缠绕的总时长
  const growOf = ch => sm(clamp((tNow - ch.delay) / DUR));    // 缓入缓出
  let tNow = 0;

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2, H / 2); ctx.scale(S.zoom, S.zoom); ctx.translate(-W / 2, -H / 2);

    tNow = t;
    const groups = chains.map(ch => {
      const total = ch.links[ch.links.length - 1].s;
      const front = total * growOf(ch);
      for (const L of ch.links) L.a = clamp((front - L.s) / (70 * k));
      return { links: ch.links, spin: 0 };
    });
    drawLinks(ctx, { chains: groups, tube: C.tube * linkR, el: camEl, az: 0,
      base: C.color.link, ox: cx, oy: yFork, scale: 1 });

    drawShed(t);
    drawButterfly(t);

    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }

  return { render };
}
