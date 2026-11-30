// ════════════════════════════════════════════════════════════════
//  织流 · 画面层：render(t) 只依赖 t 和 S（随机量全部在创建时用 rng 算好）
//  蝴蝶：与 09 同一只花瓣蝴蝶（同尺寸、同扇翅），换成紫色；纵向路径 = CONFIG.path
//  主干：从画面底边连到蝴蝶尾部，蝴蝶飞过分叉点后主干定格在分叉点
//  束线：螺旋管 —— x = cx + R(s)·sin(φ + hand·(K·s − ω·t))，深度 = cos(同一相位)
//        s = 沿轴从分叉点向上的距离；每条线的线头 = 蝴蝶滞后 lagᵢ 秒的高度（追着蝴蝶长）
// ════════════════════════════════════════════════════════════════
import { rng, clamp, lerp, ss, TAU, DEG } from '../../core/math.js';
import { createIso } from '../../core/iso.js';
import { drawPetal } from '../../core/elements/petal.js';
import { CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';

const sm = x => ss(clamp(x));
const R2 = Math.SQRT1_2;
const pow2 = x => x * x;

export const CONFIG = {
  bg: '#FFFFFF',
  line: '#8A3FFC',       // 紫线 = 蝴蝶的系列紫
  // 蝴蝶（同 09）
  pillScale: 0.95, wingspan: 0.4, el: 45,
  flapHz: [2.0, 3.6], wing: { mid: 30, amp: 28 }, down: 0.6,
  shed: 260,             // 翅边飘落花瓣
  // 蝴蝶飞行：起飞后一路加速、中途不减速（不犹豫），y = y0 − 距离 × ((t − t0)/(t1 − t0))^pow
  fly: { t0: 0.3, y0: 1.02, t1: 3.2, y1: -0.12, pow: 2.6 },   // 从画面底边起飞 → t1 时完全飞出画面顶
  // 束线
  lines: 14,
  rmax: 0.25,            // 管半径（× 画宽）
  wave: 1050,            // 交织疏密：螺旋一圈沿轴的长度（px @1080 宽）
  fanLen: 420,           // 分叉张开到满半径所需的轴向距离
  forkY: 0.74,           // 分叉点高度（× 画高）
  lag: [0.12, 0.5],      // 线头滞后蝴蝶的秒数（错落）
  spin: 0.45,            // 网管旋转（rad/s）
};

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const k = W / 1080;
  const C = CONFIG;
  const cx = W / 2, yF = H * C.forkY;
  const Rmax = W * C.rmax, K = TAU / (C.wave * k), Lf = C.fanLen * k;
  const D = yF + 60 * k;                 // 分叉点 → 出画顶
  const SPAN = D + 260 * k;              // 束线最大长度

  // ── 蝴蝶 ──
  const u = createIso(W, H).u, pk = C.pillScale * u;
  const PILL_LEN = 2 * (CAPSULE.Lc / 2 + CAPSULE.r) * pk;
  const B = loadButterfly({ seed: 17, spacing: 18, drifters: 90, hues: 'purple', mirror: true }), BF = bfPetals(B), list = BF.list;
  const s = (PILL_LEN * C.wingspan) / B.span, PETAL = 46 * s, el = C.el * DEG;
  const tailOff = (B.bodyBottom - (B.bodyTop + B.bodyBottom) / 2) * s * 0.6;   // 身体尾端相对中心的屏幕偏移（俯 45° 约缩短）

  // 单调加速：速度连续上升，没有「先快后慢再快」的停顿感；出画后保持加速继续飞远
  const FL = C.fly;
  const yAt = t => {
    const x = Math.max(0, t - FL.t0) / (FL.t1 - FL.t0);
    return (FL.y0 - (FL.y0 - FL.y1) * Math.pow(x, FL.pow)) * H;
  };
  const speedAt = t => Math.abs(yAt(t + 0.004) - yAt(t - 0.004)) / 0.008;

  const DT = 1 / 240, Ph = [0], END = 10.4;
  for (let t = 0; t < END; t += DT) Ph.push(Ph[Ph.length - 1] + TAU * lerp(C.flapHz[0], C.flapHz[1], clamp(speedAt(t) / 1500)) * DT);
  const tab = (arr, t) => { const i = clamp(t / DT, 0, arr.length - 2), a = Math.floor(i); return lerp(arr[a], arr[a + 1], i - a); };
  const wave = p => { const x = ((p / TAU) % 1 + 1) % 1, d = C.down;
    return x < d ? lerp(-1, 1, sm(x / d)) : lerp(1, -1, sm((x - d) / (1 - d))); };
  const alphaAt = t => clamp(C.wing.mid + C.wing.amp * (1 + 0.3 * clamp(speedAt(t) / 2000)) * wave(tab(Ph, t)), 2, 82) * DEG;
  const RIGHT = [R2, 0, -R2], FWD = [0, 1, 0], UP = [R2, 0, R2];
  const place = (it, t, out) => bfPlace(it, BF.rootF, { alpha: alphaAt(t), right: RIGHT, fwd: FWD, up: UP, s, el }, out);

  // 翅边飘落花瓣
  const RP = rng(53), tmp = {}, shed = [];
  const edgeIdx = list.map((p, i) => i).filter(i => list[i].wing && (list[i].e < 0.45 || list[i].drift));
  for (let j = 0; j < C.shed; j++) {
    const ts = 0.4 + RP() * 2.8;
    if (yAt(ts) < -40) continue;
    const it = list[edgeIdx[Math.floor(RP() * edgeIdx.length)]];
    place(it, ts, tmp);
    shed.push({ ts, x0: cx + tmp.sx, y0: yAt(ts) + tmp.sy, vx: (tmp.sx > 0 ? 1 : -1) * (10 + RP() * 30) + (RP() - 0.5) * 12,
      life: 2.0 + RP() * 2.0, tones: it.tone, size: PETAL * (0.95 + RP() * 0.6), spin: (RP() - 0.5) * 5, ph: RP() * TAU, a: 0.4 + RP() * 0.4 });
  }

  // ── 束线 ──
  const r = rng(14);
  const lines = Array.from({ length: C.lines }, (_, i) => ({
    phi: (Math.floor(i / 2) / (C.lines / 2)) * TAU + (i % 2) * 0.4 + (r() - 0.5) * 0.3,
    hand: i % 2 ? -1 : 1,                // 一半左旋一半右旋 → 交织成菱形网
    rk: 0.94 + r() * 0.12,
    lag: lerp(C.lag[0], C.lag[1], r()),
  }));

  const at = (L, s, t) => {
    const R = Rmax * L.rk * sm(s / Lf);
    const ph = L.phi + L.hand * (K * s - C.spin * t);
    return [cx + R * Math.sin(ph), yF - s, Math.cos(ph), R / Rmax];
  };
  // 线头：追着蝴蝶尾部（滞后 lag 秒）
  const tipY = t => yAt(t) + tailOff;
  const grownLen = (L, t) => clamp(yF - tipY(t - L.lag), 0, SPAN);

  const BUCKETS = 6;
  function strokeBuckets(paths, front) {
    for (let b = 0; b < BUCKETS; b++) {
      const segs = paths[b]; if (!segs.length) continue;
      const d01 = (b + 0.5) / BUCKETS;
      if ((d01 >= 0.5) !== front) continue;
      ctx.globalAlpha = lerp(0.4, 0.9, d01);
      ctx.lineWidth = lerp(1.3, 2.0, d01) * k;
      ctx.strokeStyle = C.line;
      ctx.beginPath();
      for (let j = 0; j < segs.length; j += 4) { ctx.moveTo(segs[j], segs[j + 1]); ctx.lineTo(segs[j + 2], segs[j + 3]); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawButterfly(t) {
    const cy = yAt(t);
    if (cy < -PETAL * 40 || cy > H + PETAL * 40) return;
    const vNow = speedAt(t), stretch = 1 + 0.10 * clamp((vNow - 900) / 1200);
    const items = list.map(it => ({ it, q: place(it, t, {}) })).sort((a, b) => a.q.depth - b.q.depth);
    const gh = clamp((vNow - 1100) / 900);                     // 极快时留两道残影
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

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    const z = S.zoom; ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);

    // 主干：画面底边 → 蝴蝶尾部（过了分叉点就停在分叉点）
    const yTop = Math.max(tipY(t), yF);
    if (yTop < H + 10 * k) {
      ctx.globalAlpha = 0.9; ctx.strokeStyle = C.line; ctx.lineWidth = 2.0 * k;
      ctx.beginPath(); ctx.moveTo(cx, H + 20 * k); ctx.lineTo(cx, yTop); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    const paths = Array.from({ length: BUCKETS }, () => []);
    const ds = 6 * k;
    const lens = lines.map(L => grownLen(L, t));
    lines.forEach((L, i) => {
      const len = Math.min(lens[i], D + 20 * k);
      if (len <= 0) return;
      let p = at(L, 0, t);
      for (let s = ds; s <= len + ds - 1e-6; s += ds) {
        const q = at(L, Math.min(s, len), t);
        const d01 = (p[2] + q[2]) / 4 + 0.5;
        paths[Math.min(BUCKETS - 1, Math.floor(d01 * BUCKETS))].push(p[0], p[1], q[0], q[1]);
        p = q;
      }
    });

    strokeBuckets(paths, false);
    strokeBuckets(paths, true);

    drawShed(t);
    drawButterfly(t);

    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }

  return { render };
}
