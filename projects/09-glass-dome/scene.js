// 蝶破穹顶 —— 画面层（草稿 v3）
// 天空是一整片水平的玻璃天顶，从左到右没有边界（近边线横贯全幅）；
// 蝴蝶在下方的白空中两段提速 → 后撤蓄力 → 极快地撞穿天顶 → 玻璃向四周崩开、彩色的折射碎片落下 → 蝴蝶冲出画面
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, TAU, DEG, rgba } from '../../core/math.js';
import { createIso } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { drawPetal } from '../../core/elements/petal.js';
import { CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';

const sm = x => ss(clamp(x));
const R2 = Math.SQRT1_2;
const pow2 = x => x * x, pow3 = x => x * x * x;

export const CONFIG = {
  pillScale: 0.95,
  wingspan: 0.4,
  el: 45,
  ceil: { y: 0.235, depth: 0.16, thick: 0.012 },   // 天顶近边线的高度 / 可见玻璃面的纵深 / 板厚（都占画面高）
  hit: { dx: 0.0, dy: 0.048 },                      // 撞点相对近边线的位置（dx = 横向偏移；dy = 上方多少）
  glass: { edge: '#E8EEF7', line: '#FFFFFF' },
  // 蝴蝶的位置关键点：[秒, 纵向位置（占画面高）, 到这一点用的缓动]
  path: [
    [0.0, 0.95, 'io'], [1.2, 0.92, 'io'],
    [2.4, 0.80, 'in'],       // 第一段提速
    [3.25, 0.755, 'out'],    // 滑一下
    [4.10, 0.60, 'in'],      // 第二段提速
    [4.55, 0.645, 'io'],     // 后撤蓄力（往回沉一点）
    [4.85, null, 'in3'],     // 总攻：极快撞穿（null = 自动填撞点）
  ],
  flapHz: [2.0, 3.6],
  wing: { mid: 30, amp: 28 },
  down: 0.6,
  shed: 560,
};

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const u = createIso(W, H).u, k = CONFIG.pillScale * u;
  const PILL_LEN = 2 * (CAPSULE.Lc / 2 + CAPSULE.r) * k;
  const B = loadButterfly({ seed: 17, spacing: 18, drifters: 90, hues: 'blue', mirror: true }), BF = bfPetals(B), list = BF.list;
  const s = (PILL_LEN * CONFIG.wingspan) / B.span, PETAL = 46 * s, el = CONFIG.el * DEG;
  const cx = W / 2, A = ACTS, END = A.结束;

  // ── 天顶的屏幕位置 ──
  const yE = H * CONFIG.ceil.y;                          // 近边线
  const depth = H * CONFIG.ceil.depth;                   // 可见玻璃面往上延伸的距离
  const HIT = { x: cx + CONFIG.hit.dx * W, y: yE - CONFIG.hit.dy * H };
  CONFIG.path[CONFIG.path.length - 1][1] = HIT.y / H;

  // ── 蝴蝶路径：关键点 + 每段缓动 ──
  const EASE = { io: sm, out: x => 1 - pow2(1 - x), in: pow2, in3: pow3 };
  const yAt = t => {
    const K = CONFIG.path;
    if (t <= K[0][0]) return K[0][1] * H;
    for (let i = 1; i < K.length; i++) if (t <= K[i][0]) {
      const [t0, y0] = K[i - 1], [t1, y1] = K[i], k = clamp((t - t0) / (t1 - t0));
      return lerp(y0, y1, EASE[K[i][2]](k)) * H;
    }
    // 穿破之后：一冲 → 减速 → 匀速飞走（出画）
    const T1 = K[K.length - 1][0], dt = t - T1;
    const v = lerp(1700, 950, sm(dt / 0.5));
    return HIT.y - (1700 * dt + (v - 1700) * dt * 0.5);
  };
  const speedAt = t => Math.abs(yAt(t + 0.004) - yAt(t - 0.004)) / 0.008;   // px/s，用来带振翅和花瓣密度

  // ── 振翅相位（随速度）──
  const DT = 1 / 240, Ph = [0];
  for (let t = 0; t < END + 0.4; t += DT) Ph.push(Ph[Ph.length - 1] + TAU * lerp(CONFIG.flapHz[0], CONFIG.flapHz[1], clamp(speedAt(t) / 1500)) * DT);
  const tab = (arr, t) => { const i = clamp(t / DT, 0, arr.length - 2), a = Math.floor(i); return lerp(arr[a], arr[a + 1], i - a); };
  const wave = p => { const x = ((p / TAU) % 1 + 1) % 1, d = CONFIG.down;
    return x < d ? lerp(-1, 1, sm(x / d)) : lerp(1, -1, sm((x - d) / (1 - d))); };
  const alphaAt = t => clamp(CONFIG.wing.mid + CONFIG.wing.amp * (1 + 0.3 * clamp(speedAt(t) / 2000)) * wave(tab(Ph, t)), 2, 82) * DEG;
  const RIGHT = [R2, 0, -R2], FWD = [0, 1, 0], UP = [R2, 0, R2];
  const place = (it, t, out) => bfPlace(it, BF.rootF, { alpha: alphaAt(t), right: RIGHT, fwd: FWD, up: UP, s, el }, out);

  // ── 天顶碎裂：撞点周围的玻璃崩成不规则三角碎片 ──
  const RS = rng(41);
  const HIT_T = A.撞击, shards = [];
  const shardCols = ['#FFB27A', '#FFD9A0', '#8FE8C6', '#A9D6FF', '#E3B7FF', '#FFFFFF'];
  for (let i = 0; i < 320; i++) {
    const ang = RS() * TAU, rr = Math.pow(RS(), 0.55);
    const px = HIT.x + Math.cos(ang) * rr * W * 0.24, py = HIT.y - 4 + Math.sin(ang) * rr * 40;
    const big = RS() < 0.16;                                               // 少量大块 + 大量细片
    const size = big ? (16 + RS() * 14) * (0.85 + rr * 0.4) : (4 + RS() * 11) * (0.7 + rr);
    const tri = big
      ? [[0, 0], [size * (0.7 + RS() * 0.7), -size * (0.25 + RS() * 0.5)], [-size * (0.5 + RS() * 0.6), -size * (0.35 + RS() * 0.6)]]
      : [[0, 0], [size * (0.8 + RS() * 1.2), -size * (0.1 + RS() * 0.5)], [-size * (0.3 + RS() * 0.5), -size * (0.4 + RS() * 0.8)]];
    shards.push({ px, py, tri, vx: Math.cos(ang) * (140 + RS() * 520), vy: Math.sin(ang) * (70 + RS() * 260) - 60 - RS() * 180,
      spin: (RS() - 0.5) * 14, life: 2.2 + RS() * 2.4, sway: RS() * TAU, col: shardCols[Math.floor(RS() * shardCols.length)] });
  }
  // 玻璃粉尘：极细的亮点，跟着碎片一起飘
  const dust = Array.from({ length: 180 }, () => { const ang = RS() * TAU, dd = RS() * W * 0.3;
    return { px: HIT.x + Math.cos(ang) * dd * (0.2 + RS()), py: HIT.y + Math.sin(ang) * 30 * RS(),
      vx: Math.cos(ang) * (60 + RS() * 320), vy: Math.sin(ang) * (40 + RS() * 160) - RS() * 120,
      life: 1.8 + RS() * 2.2, size: 0.8 + RS() * 2.0, col: shardCols[Math.floor(RS() * shardCols.length)] }; });
  const sparks = Array.from({ length: 90 }, () => ({ a: RS() * TAU, sp: 180 + RS() * 520, life: 0.5 + RS() * 0.8, size: 1.2 + RS() * 2.2 }));

  // ── 翅边飘落花瓣（速度越快，掉得越密）──
  const RP = rng(53), tmp = {}, shed = [];
  const edgeIdx = list.map((p, i) => i).filter(i => list[i].wing && (list[i].e < 0.45 || list[i].drift));
  for (let j = 0; j < CONFIG.shed; j++) {
    let ts = 1.0 + RP() * (END - 1.4);
    if (RP() < 0.35) ts = 4.2 + RP() * 0.65;                       // 总攻那一下格外密
    const it = list[edgeIdx[Math.floor(RP() * edgeIdx.length)]];
    place(it, ts, tmp);
    shed.push({ ts, x0: cx + tmp.sx, y0: yAt(ts) + tmp.sy, vx: (tmp.sx > 0 ? 1 : -1) * (10 + RP() * 30) + (RP() - 0.5) * 12,
      life: 2.6 + RP() * 2.4, tones: it.tone, size: PETAL * (0.95 + RP() * 0.6), spin: (RP() - 0.5) * 5, ph: RP() * TAU,
      a: 0.45 + RP() * 0.4 });
  }

  // ── 天顶：横贯全幅的玻璃面 + 阳光折射的彩色 + 撞出的洞 ──
  const SPEC = ['#FFB27A', '#FFD9A0', '#8FE8C6', '#A9D6FF', '#E3B7FF'];   // 折射色：暖金 → 薄荷 → 冰蓝 → 淡紫（都很淡）
  function drawCeiling(t) {
    const a = sm((t - A.显现) / 1.6);
    if (a <= 0.004) return;
    ctx.save();
    // 玻璃面：中性灰白的透光，往上淡出（不用淡蓝）
    const g = ctx.createLinearGradient(0, yE, 0, yE - depth);
    g.addColorStop(0, 'rgba(238,238,242,0.55)'); g.addColorStop(0.22, 'rgba(247,246,244,0.38)');
    g.addColorStop(0.6, 'rgba(253,252,250,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(0, yE - depth, W, depth);
    // 阳光折射：几道很淡的横向彩虹，缓慢流动
    for (let i = 0; i < 5; i++) {
      const yy = yE - depth * (0.12 + 0.16 * i), hh = depth * (0.05 + 0.02 * i), drift = ((t * (9 + i * 5) + i * 260) % (W + 600)) - 300;
      const lg = ctx.createLinearGradient(drift - 320, 0, drift + 320, 0);
      lg.addColorStop(0, rgba(SPEC[i % SPEC.length], 0));
      lg.addColorStop(0.35, rgba(SPEC[i % SPEC.length], 0.20));
      lg.addColorStop(0.55, rgba(SPEC[(i + 2) % SPEC.length], 0.16));
      lg.addColorStop(1, rgba(SPEC[i % SPEC.length], 0));
      ctx.fillStyle = lg; ctx.fillRect(0, yy, W, hh);
    }
    ctx.globalAlpha = 1;
    // 细闪（玻璃的微小高光）
    for (let i = 0; i < 26; i++) {
      const sx = ((i * 173.7) % W), sy = yE - depth * (0.05 + ((i * 0.37) % 0.9)), tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.2 + i));
      ctx.globalAlpha = tw * 0.5 * a; ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
    // 近边线：一条亮线 + 下方板厚，横贯全幅；撞破后中间断开
    const brk = sm((t - A.碎裂) / 0.12);
    const gap = brk * W * 0.24;
    ctx.strokeStyle = 'rgba(196,202,214,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, yE); ctx.lineTo(cx - gap, yE); ctx.moveTo(cx + gap, yE); ctx.lineTo(W, yE); ctx.stroke();
    ctx.strokeStyle = rgba('#FFFFFF', 0.9 * a); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, yE - 1.2); ctx.lineTo(cx - gap, yE - 1.2); ctx.moveTo(cx + gap, yE - 1.2); ctx.lineTo(W, yE - 1.2); ctx.stroke();
    // 破口：露出天空；远侧（上缘）看得见玻璃的厚度断面 → 有立体感；边缘参差；几秒后淡掉
    if (brk > 0) {
      const rr = W * 0.13 * brk, ry = rr * 0.40, hy = yE - rr * 0.32;
      const rimA = brk * (1 - sm((t - A.碎裂 - 2.2) / 1.8));
      const th = H * CONFIG.ceil.thick * 1.3 * brk;
      const pts = [], NP2 = 60;
      for (let i = 0; i <= NP2; i++) { const a2 = (i / NP2) * TAU, j = 1 + 0.07 * Math.sin(i * 2.7) + 0.045 * Math.sin(i * 5.3 + 1.1) + 0.03 * Math.sin(i * 9.1);
        pts.push([cx + Math.cos(a2) * rr * j, hy + Math.sin(a2) * ry * j]); }
      ctx.save();
      ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath();
      ctx.fillStyle = P.white; ctx.fill();
      if (rimA > 0.01) {
        // 洞壁：上半弧往后退一点 = 玻璃厚度（远处那一侧才看得见）
        ctx.beginPath();
        for (let i = NP2 / 2; i <= NP2; i++) { const [x, y] = pts[i]; ctx.lineTo(x, y); }
        for (let i = NP2; i >= NP2 / 2; i--) { const [x, y] = pts[i]; ctx.lineTo(x, y - th); }
        ctx.closePath();
        const wg = ctx.createLinearGradient(0, hy - ry - th, 0, hy - ry + th);
        wg.addColorStop(0, 'rgba(252,253,255,0.45)'); wg.addColorStop(0.5, 'rgba(236,240,247,0.5)'); wg.addColorStop(1, 'rgba(255,255,255,0.25)');
        ctx.globalAlpha = rimA; ctx.fillStyle = wg; ctx.fill();
        // 远处洞口的亮边（玻璃上表面的反光）
        ctx.beginPath();
        for (let i = NP2 / 2; i <= NP2; i++) { const [x, y] = pts[i]; i > NP2 / 2 ? ctx.lineTo(x, y - th) : ctx.moveTo(x, y - th); }
        ctx.globalAlpha = 0.9 * rimA; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.4; ctx.stroke();
        // 近处断面的彩色折射边
        ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath();
        ctx.globalAlpha = 0.75 * rimA; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.6; ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawShards(t) {
    const age = t - A.碎裂; if (age <= 0 || age > 4.4) return;
    ctx.save();
    for (const sh of shards) {
      const k = age / sh.life; if (k >= 1) continue;
      const al = 1 - sm(k);
      const x = sh.px + sh.vx * age + Math.sin(age * 2.0 + sh.sway) * 10 * age;
      const y = sh.py + sh.vy * age + 520 * age * age;
      ctx.save(); ctx.translate(x, y); ctx.rotate(sh.spin * age);
      ctx.beginPath(); ctx.moveTo(...sh.tri[0]); ctx.lineTo(...sh.tri[1]); ctx.lineTo(...sh.tri[2]); ctx.closePath();
      ctx.globalAlpha = 0.10 * al; ctx.fillStyle = sh.col; ctx.fill();
      ctx.globalAlpha = 0.55 * al; ctx.strokeStyle = sh.col; ctx.lineWidth = 2.2; ctx.stroke();   // 彩色折射的边
      ctx.globalAlpha = 0.9 * al; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 0.9; ctx.stroke();  // 玻璃的白边
      ctx.restore();
    }
    ctx.restore();
  }

  function drawDust(t) {
    const age = t - A.碎裂; if (age <= 0 || age > 4) return;
    ctx.save();
    for (const d of dust) {
      const k = age / d.life; if (k >= 1) continue;
      ctx.globalAlpha = (1 - k) * 0.7; ctx.fillStyle = d.col;
      ctx.fillRect(d.px + d.vx * age, d.py + d.vy * age + 460 * age * age, d.size, d.size);
    }
    ctx.restore();
  }

  function drawSparks(t) {
    const age = t - A.碎裂; if (age < 0 || age > 1.2) return;
    ctx.save(); ctx.globalAlpha = 1;
    for (const sp of sparks) { const a = 1 - age / sp.life; if (a <= 0) continue;
      ctx.globalAlpha = a * 0.85; ctx.fillStyle = SPEC[Math.floor(sp.a * 3) % SPEC.length];
      ctx.beginPath(); ctx.arc(HIT.x + Math.cos(sp.a) * sp.sp * age * (1 - age * 0.3), HIT.y + Math.sin(sp.a) * sp.sp * age + 380 * age * age, sp.size, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  function drawRing(t) {
    const age = t - A.撞击; if (age < 0 || age > 0.55) return;
    const rr = W * (0.03 + 0.42 * sm(age / 0.45)), a = 1 - sm(age / 0.55);
    ctx.save(); ctx.globalAlpha = 0.7 * a; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 5 * a + 1;
    ctx.beginPath(); ctx.ellipse(HIT.x, HIT.y, rr, rr * 0.30, 0, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 0.45 * a; ctx.strokeStyle = rgba(SPEC[1], 0.9); ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(HIT.x, HIT.y, rr * 1.06, rr * 0.33, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  function drawFlash(t) {
    const a = t < A.碎裂 ? sm((t - A.撞击) / 0.07) : 1 - sm((t - A.碎裂) / 0.22);
    if (a <= 0.01) return;
    const g = ctx.createRadialGradient(HIT.x, HIT.y, 0, HIT.x, HIT.y, W * 0.13);
    g.addColorStop(0, rgba('#FFFFFF', 0.95 * a)); g.addColorStop(0.35, rgba('#FFF3E4', 0.5 * a)); g.addColorStop(1, rgba('#FFF3E4', 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(HIT.x, HIT.y, W * 0.22, 0, TAU); ctx.fill();
  }

  function drawCracks(t) {
    const a = sm((t - A.撞击) / 0.08) * (1 - sm((t - A.碎裂) / 0.07));
    if (a <= 0.01) return;
    const RC = rng(5);
    ctx.save(); ctx.strokeStyle = rgba('#FFFFFF', 0.95 * a); ctx.lineWidth = Math.max(1, 0.24 * u);
    for (let i = 0; i < 13; i++) {
      const ang = RC() * TAU, len = W * (0.05 + RC() * 0.13); let x = HIT.x, y = HIT.y;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let d = 1; d <= 4; d++) { const r = (d / 4) * len;
        x = HIT.x + Math.cos(ang + (RC() - 0.5) * 0.5) * r; y = HIT.y + Math.sin(ang + (RC() - 0.5) * 0.5) * r * 0.35; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.restore();
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawCeiling(t);
    drawCracks(t);

    const cy = yAt(t);
    const vNow = speedAt(t), stretch = 1 + 0.10 * clamp((vNow - 900) / 1200);       // 冲得快时轻微纵向拉伸
    const items = list.map(it => { const q = place(it, t, {}); return { it, q }; }).sort((a, b) => a.q.depth - b.q.depth);
    const gh = clamp((vNow - 1100) / 900);                                           // 极快时留两道残影
    if (gh > 0.02) for (const [dy, al] of [[52, 0.16], [108, 0.07]]) for (const { it, q } of items)
      drawPetal(ctx, cx + q.sx, cy + dy + q.sy * stretch, PETAL * it.size, q.ang, q.flip, it.tone, it.alpha * al * gh);
    for (const { it, q } of items) drawPetal(ctx, cx + q.sx, cy + q.sy * stretch, PETAL * it.size, q.ang, q.flip, it.tone, it.alpha);

    for (const d of shed) {
      const age = t - d.ts; if (age <= 0 || age >= d.life) continue;
      const m = (1 - Math.exp(-age * 1.5)) / 1.5;
      drawPetal(ctx, d.x0 + d.vx * m + Math.sin(age * 3 + d.ph) * 3, d.y0 + 46 * age + 26 * age * age,
        d.size, d.spin * age + d.ph, Math.cos(age * 4 + d.ph), d.tones, d.a * Math.pow(1 - age / d.life, 1.2) * sm(age / 0.15));
    }
    drawShards(t);
    drawDust(t);
    drawSparks(t);
    drawRing(t);
    drawFlash(t);
    ctx.globalAlpha = 1;
  }
  return { render };
}
