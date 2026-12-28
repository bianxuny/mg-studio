// ════════════════════════════════════════════════════════════════
//  深海虾 · 点阵造型（一只）
//
//  物种原型：深海红虾（Aristeus / Acanthephyra 类）—— 猩红色体、带齿的长额剑、
//  大复眼、极长的两对触角、细长步足、腹下 5 对桨状游泳足、6 节腹甲、扇形尾扇，
//  腹面一排发光器（photophores）。
//
//  画法：Canvas 2D 平涂，只有半调方点，无光照 / 材质 / 渐变（同 26 遥测鳐、33 水母）。
//  颜色用 IBM Carbon red 色阶代替系列蓝，发光器用一点冰青。
//
//  局部坐标：R = 体长的一半（额剑尖 → 尾扇尖约 2R）；
//    s ∈ [0,1] 自头向尾沿体轴的参数（0 = 额剑尖，1 = 尾扇尖），
//    v 是垂直于体轴的偏移（负 = 背侧 / 上，正 = 腹侧 / 下）。
//  船体沿一条可弯曲的轴线排布：bend 越大，腹部越向下卷（尾击 / 屈腹）。
//  所有随机量在模块加载时用 rng(seed) 一次算好 → 任意帧可复现。
// ════════════════════════════════════════════════════════════════
import { rng, clamp, lerp, ss, TAU } from '../../core/math.js';

export const SC = {
  redDeep: '#A2191F',  // red 70 —— 最深（体节缝、额剑齿）
  red: '#DA1E28',      // red 60 —— 背侧
  redHi: '#FA4D56',    // red 50 —— 主体
  coral: '#FF8389',    // red 40 —— 腹侧
  blush: '#FFB3B8',    // red 30 —— 腹缘 / 步足
  pale: '#FFD7D9',     // red 20 —— 高光
  mist: '#FFF1F1',     // red 10 —— 最亮高光
  ink: '#2C0A0E',      // 复眼
  glow: '#9CF2EE',     // 发光器（冰青）
};

// ── 体轴半高（s → 半高，单位 R）：头胸甲隆起 → 腹部 6 节渐收 → 尾柄
const HK = [
  [0.050, 0.036], [0.075, 0.070], [0.105, 0.100], [0.145, 0.126],
  [0.200, 0.146], [0.270, 0.154], [0.340, 0.151], [0.400, 0.140],
  [0.460, 0.138], [0.530, 0.141], [0.600, 0.133], [0.670, 0.121],
  [0.740, 0.107], [0.810, 0.092], [0.870, 0.078], [0.910, 0.063],
];
function makeCurve(tbl) {
  const ts = tbl.map(p => p[0]), vs = tbl.map(p => p[1]);
  return s => {
    if (s <= ts[0]) return vs[0];
    if (s >= ts[ts.length - 1]) return vs[vs.length - 1];
    let i = 0; while (i < ts.length - 2 && s > ts[i + 1]) i++;
    const k = (s - ts[i]) / (ts[i + 1] - ts[i]);
    const p0 = vs[Math.max(0, i - 1)], p1 = vs[i], p2 = vs[i + 1], p3 = vs[Math.min(vs.length - 1, i + 2)];
    return 0.5 * (2 * p1 + (-p0 + p2) * k + (2 * p0 - 5 * p1 + 4 * p2 - p3) * k * k + (-p0 + 3 * p1 - 3 * p2 + p3) * k * k * k);
  };
}
export const H = makeCurve(HK);

// ── 体轴：从 (1, 0) 向左积分；phi = 切线倾角（0 = 水平向左，正 = 向下弯）
const AM = 64;
export function buildAxis(bend) {
  const ax = new Float32Array((AM + 1) * 2);
  let x = 1.0, y = 0;
  ax[0] = x; ax[1] = y;
  const ds = 1 / AM;
  for (let i = 1; i <= AM; i++) {
    const s = (i - 0.5) * ds;
    const phi = bend * ss(clamp((s - 0.34) / 0.56));
    x -= 2 * ds * Math.cos(phi);
    y += 2 * ds * Math.sin(phi);
    ax[i * 2] = x; ax[i * 2 + 1] = y;
  }
  return ax;
}

// 体轴上的点 (s, v) → 局部 (x, y, phi)
export function bp(s, v, ax) {
  const q = clamp(s, 0, 1) * AM;
  const i = Math.min(AM - 1, Math.floor(q)), k = q - i;
  const x0 = ax[i * 2], y0 = ax[i * 2 + 1], x1 = ax[(i + 1) * 2], y1 = ax[(i + 1) * 2 + 1];
  const px = lerp(x0, x1, k), py = lerp(y0, y1, k);
  const phi = Math.atan2(y1 - y0, -(x1 - x0));
  return [px + Math.sin(phi) * v, py + Math.cos(phi) * v, phi];
}

// 腹甲分节缝位置
const SEGS = [0.42, 0.495, 0.57, 0.645, 0.72, 0.795, 0.87];

function inEll(x, y, cx, cy, rx, ry) {
  const dx = (x - cx) / rx, dy = (y - cy) / ry;
  return dx * dx + dy * dy < 1;
}

// ── 曲线采样（Catmull-Rom）：给触角鞭用，返回带法线的点列
function crSamples(pts, step) {
  const fine = [];
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    for (let j = 0; j < 20; j++) {
      const t = j / 20;
      const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
      fine.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  fine.push(pts[n - 1]);
  const cum = [0];
  for (let i = 1; i < fine.length; i++) cum.push(cum[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const total = cum[cum.length - 1];
  const out = [];
  let seg = 0;
  for (let d = step * 0.5; d < total; d += step) {
    while (seg < cum.length - 2 && cum[seg + 1] < d) seg++;
    const k = (d - cum[seg]) / (cum[seg + 1] - cum[seg] || 1);
    const x = lerp(fine[seg][0], fine[seg + 1][0], k), y = lerp(fine[seg][1], fine[seg + 1][1], k);
    const a = fine[Math.max(0, seg - 1)], b = fine[Math.min(fine.length - 1, seg + 2)];
    const tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1;
    out.push({ x, y, nx: -ty / tl, ny: tx / tl, q: d / total });
  }
  return out;
}

// 叶片填充（在给定坐标系里）：从 (ox,oy) 沿 ang 方向长 L、最大半宽 W
function leafInto(arr, ox, oy, ang, L, W, r, o = {}) {
  const step = o.step ?? 0.0115;
  const c = Math.cos(ang), s = Math.sin(ang);
  const toneDark = o.toneDark ?? SC.red, toneMain = o.toneMain ?? SC.redHi, toneEdge = o.toneEdge ?? SC.coral;
  const soil = o.soil;                                   // 每点额外 (s, v) 的空间权重
  for (let p = 0.006; p < L; p += step) {
    const t = p / L;
    const half = W * Math.pow(Math.sin(Math.PI * Math.min(1, t)), 0.62) + 0.002;
    for (let w = -half; w <= half; w += step) {
      const ww = w + (r() - 0.5) * step * 0.7;
      const k1 = r(), k2 = r();
      if (Math.abs(ww) > half) continue;
      // 边缘稀疏：服从叶片轮廓
      const e = Math.abs(ww) / half;
      if (k1 < 0.05 + 0.42 * ss(clamp((e - 0.72) / 0.28))) continue;
      let tone = toneMain;
      if (Math.abs(ww) < half * 0.2) tone = toneDark;     // 中肋
      else if (e > 0.72) tone = toneEdge;
      if (k2 < 0.16) tone = toneMain;
      const d = {
        p: ox + p * c - ww * s,
        w: oy + p * s + ww * c,
        tone, rr: (o.rr ?? 0.0062) + 0.0028 * k2, ph: k2 * TAU, a: o.a ?? 0.95,
      };
      if (soil) { const sp = soil(p, ww); d.s = sp[0]; d.v = sp[1]; }
      arr.push(d);
    }
  }
}

// ════════════════════════════════════════════════════════════════
//  一次算好全部点：体表 / 节缝 / 额剑 / 复眼 / 触角 / 步足 / 游泳足 / 尾扇 / 发光器
// ════════════════════════════════════════════════════════════════
let _data = null;
export function getShrimpData() {
  if (_data) return _data;

  // ── ① 体表点云
  const r = rng(3401);
  const body = [];
  const STEP = 0.0165;
  const SSTEP = STEP * 0.5;               // s 跨 2R、v 跨 R → s 方向步长减半，才是均匀方格
  for (let s = 0.046; s <= 0.915; s += SSTEP) {
    const s1 = s + (r() - 0.5) * SSTEP * 0.9;
    const h1 = H(clamp(s1, 0.04, 0.92));
    if (h1 < 0.03) continue;
    for (let v = -h1; v <= h1 * 0.97; v += STEP) {
      const vv = v + (r() - 0.5) * STEP * 0.9;
      const k1 = r(), k2 = r(), k3 = r();
      if (vv < -h1 * 1.03 || vv > h1 * 1.0) continue;
      const u = vv / h1;                                  // -1 背顶 … 0 中线 … +1 腹底
      const e = Math.abs(u);
      let drop = 0.03 + 0.46 * ss(clamp((e - 0.70) / 0.30));
      if (s1 < 0.08) drop += 0.28 * ss(clamp((0.08 - s1) / 0.03));
      if (k1 < drop) continue;

      let tone, rr = 0.0060 + 0.0036 * k3;
      if (u < 0) {
        // 背侧：深
        tone = k2 < 0.50 ? SC.red : (k2 < 0.86 ? SC.redHi : SC.redDeep);
      } else if (e < 0.5) {
        tone = k2 < 0.5 ? SC.redHi : SC.coral;
      } else if (e < 0.82) {
        tone = k2 < 0.6 ? SC.coral : SC.blush;
      } else {
        tone = k2 < 0.65 ? SC.blush : SC.pale;
      }
      // 高光：头胸甲背侧一块小亮斑（保持半调，不挖出白洞）
      if (((s1 - 0.205) / 0.055) ** 2 + ((u + 0.55) / 0.17) ** 2 < 1) tone = k2 < 0.55 ? SC.blush : SC.pale;
      // 高光：每节腹甲前上方的小亮斑
      for (let j = 0; j < 6; j++) {
        const sc = SEGS[j] + 0.030;
        if (((s1 - sc) / 0.018) ** 2 + ((u + 0.64) / 0.12) ** 2 < 1) tone = k2 < 0.6 ? SC.blush : SC.pale;
      }
      // 头胸甲内（肝胰腺）一块略深的斑
      if (((s1 - 0.27) / 0.075) ** 2 + ((u - 0.10) / 0.34) ** 2 < 1 && k2 < 0.62) tone = SC.redDeep;
      // 背脊线（沿背部中线一排深点）
      if (u > -0.98 && u < -0.88 && k2 < 0.7) tone = SC.redDeep;

      body.push({ s: s1, v: vv, tone, rr, ph: k2 * TAU, dly: 0.02 + 0.55 * ss(clamp(s1)) + 0.06 * k3 });
    }
  }

  // ── ② 腹甲分节缝 + 头胸甲后缘 + 鳃盖沟
  const segs = [];
  const rs = rng(3411);
  const addLine = (sb, curve, toneSet) => {
    for (let u = -0.97; u <= 0.97; u += 0.105) {
      const s = sb + curve(u) + (rs() - 0.5) * 0.004;
      const v = u * H(clamp(s, 0.04, 0.92));
      segs.push({
        s, v,
        tone: toneSet[Math.floor(rs() * toneSet.length)],
        rr: 0.0058 + 0.0014 * rs(), ph: rs() * TAU, a: 0.88,
        dly: 0.02 + 0.55 * ss(clamp(s)),
      });
    }
  };
  for (const sb of SEGS) addLine(sb, u => 0.012 * (u * u - 0.28), [SC.redDeep, SC.red, SC.red]);
  addLine(0.405, u => 0.014 * u * u - 0.006, [SC.redDeep, SC.red]);        // 头胸甲后缘
  // 鳃盖沟：一道弯弧
  for (let q = 0; q <= 1; q += 0.075) {
    const s = 0.295 + 0.105 * q;
    const u = -0.12 + 0.80 * Math.pow(q, 1.4);
    segs.push({ s, v: u * H(s), tone: SC.redDeep, rr: 0.0058, ph: rs() * TAU, a: 0.85, dly: 0.02 + 0.55 * s });
  }

  // ── ③ 额剑（带齿）
  const rostrum = [];
  const ro = rng(3421);
  const oc = document.createElement('canvas').getContext('2d');
  const roPath = new Path2D();
  roPath.moveTo(0.795, -0.076);
  roPath.quadraticCurveTo(0.985, -0.118, 1.105, -0.112);
  roPath.quadraticCurveTo(0.96, -0.144, 0.795, -0.136);
  roPath.closePath();
  for (let x = 0.79; x < 1.12; x += 0.011) {
    for (let y = -0.150; y < -0.068; y += 0.011) {
      const xx = x + (ro() - 0.5) * 0.008, yy = y + (ro() - 0.5) * 0.008;
      const k1 = ro(), k2 = ro();
      if (!oc.isPointInPath(roPath, xx, yy)) continue;
      if (k1 < 0.10) continue;
      const tone = xx > 1.0 ? SC.redHi : (yy < -0.122 ? SC.red : (k2 < 0.5 ? SC.redHi : SC.red));
      rostrum.push({ x: xx, y: yy, tone, rr: 0.0052 + 0.0024 * k2, ph: k2 * TAU, dly: 0.02 + 0.10 * (1.09 - xx) });
    }
  }
  // 额剑齿：6 枚小三角
  for (let i = 0; i < 6; i++) {
    const t = 0.13 + 0.145 * i;
    const ex = lerp(0.80, 1.055, t), ey = lerp(-0.136, -0.116, t);
    const tooth = [[ex - 0.011, ey + 0.004], [ex + 0.013, ey + 0.003], [ex + 0.019, ey - 0.015]];
    for (let n = 0; n < 5; n++) {
      const a = ro(), b = ro();
      const mx = lerp(lerp(tooth[0][0], tooth[1][0], a), tooth[2][0], b);
      const my = lerp(lerp(tooth[0][1], tooth[1][1], a), tooth[2][1], b);
      rostrum.push({ x: mx, y: my, tone: SC.redDeep, rr: 0.0050 + 0.0016 * ro(), ph: b * TAU, dly: 0.04 + 0.10 * (1.09 - ex) });
    }
  }

  // ── ④ 复眼（深色圆球 + 高光）
  const eye = [];
  const re = rng(3431);
  const EX = 0.826, EY = -0.062, ER = 0.043;
  for (let dx = -ER; dx <= ER; dx += 0.011) {
    for (let dy = -ER; dy <= ER; dy += 0.011) {
      const x = EX + dx + (re() - 0.5) * 0.007, y = EY + dy + (re() - 0.5) * 0.007;
      const rho = Math.hypot(x - EX, y - EY) / ER;
      const k1 = re(), k2 = re();
      if (rho > 1) continue;
      if (k1 < 0.25 * ss(clamp((rho - 0.7) / 0.3))) continue;
      let tone = SC.ink;
      if (rho > 0.70) tone = SC.redDeep;
      if (inEll(x, y, EX - 0.015, EY - 0.017, 0.016, 0.012)) tone = SC.pale;
      if (inEll(x, y, EX + 0.020, EY + 0.022, 0.010, 0.008)) tone = SC.redDeep;
      eye.push({ x, y, tone, rr: 0.0066 + 0.0026 * k2, ph: k2 * TAU, dly: 0.05 });
    }
  }
  // 眼柄：连接头前的一小段
  for (let q = 0; q <= 1; q += 0.12) {
    eye.push({ x: lerp(0.870, EX + 0.018, q), y: lerp(-0.040, EY, q), tone: SC.red, rr: 0.008, ph: q * TAU, dly: 0.05 });
  }

  // ── ⑤ 触角：两根小触角 + 一根长鞭 + 一片鳞片
  const antennae = [];
  const ANT_DEFS = [
    { pts: [[0.80, -0.048], [0.99, -0.128], [1.13, -0.30], [1.08, -0.50], [0.88, -0.64], [0.56, -0.72], [0.20, -0.74], [-0.22, -0.70]],
      ph: 0.0, amp: 0.052, freq: 1.55, r0: 0.0088, r1: 0.0046, step: 0.011, base: 0.04 },
    { pts: [[0.81, -0.028], [0.96, -0.064], [1.08, -0.17], [1.10, -0.30], [0.99, -0.41], [0.80, -0.47], [0.54, -0.49]],
      ph: 1.7, amp: 0.044, freq: 1.85, r0: 0.0080, r1: 0.0044, step: 0.011, base: 0.05 },
    { pts: [[0.78, 0.052], [0.95, 0.124], [1.05, 0.26], [0.99, 0.43], [0.80, 0.58], [0.52, 0.69], [0.18, 0.75], [-0.20, 0.77], [-0.60, 0.74]],
      ph: 0.9, amp: 0.060, freq: 1.25, r0: 0.0092, r1: 0.0045, step: 0.011, base: 0.05 },
  ];
  for (const def of ANT_DEFS) {
    const ra = rng(3441 + antennae.length);
    const rows = [];
    for (const sp of crSamples(def.pts, def.step)) {
      const k = ra();
      const tone = sp.q < 0.15 ? SC.redHi : (sp.q < 0.45 ? SC.coral : (sp.q < 0.8 ? SC.blush : SC.pale));
      rows.push({
        x: sp.x, y: sp.y, nx: sp.nx, ny: sp.ny, q: sp.q,
        rr: lerp(def.r0, def.r1, Math.pow(sp.q, 0.7)) * (0.85 + 0.3 * k),
        tone, a: lerp(1.0, 0.62, sp.q), ph: k * TAU, dly: def.base + 0.55 * sp.q,
        amp: def.amp, freq: def.freq, wph: def.ph,
      });
    }
    antennae.push(rows);
  }
  // 触角鳞片（scaphocerite）：头前伸的一片叶
  const scale = [];
  leafInto(scale, 0.79, 0.022, 0.09, 0.36, 0.044, rng(3451), {
    step: 0.012, toneDark: SC.red, toneMain: SC.redHi, toneEdge: SC.coral, rr: 0.0060, a: 0.9,
  });

  // ── ⑥ 步足（5 对）：细长、有节、前两对带小螯
  const legs = [];
  const rl = rng(3461);
  const LEG_S = [0.170, 0.212, 0.254, 0.296, 0.338];
  const LEG_L = [0.30, 0.27, 0.24, 0.21, 0.19];
  for (let i = 0; i < 5; i++) {
    const s = LEG_S[i];
    const sos = [0.46, -0.30, 0.38, 0.12];
    const bl = [0.40, 0.28, 0.20, 0.12].map(k => LEG_L[i] * k);
    const dots = [];
    let px = 0, pz = 0;
    const pts = [[0, 0]];
    for (let j = 0; j < 4; j++) {
      px += bl[j] * Math.cos(sos[j]);
      pz += bl[j] * Math.sin(sos[j]);
      pts.push([pz, px]);
    }
    const addChain = (chain, r0, r1, w) => {
      for (let j = 0; j < chain.length - 1; j++) {
        const a = chain[j], b = chain[j + 1];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const n = Math.max(2, Math.round(len / 0.012));
        for (let k = 0; k <= n; k++) {
          const t = k / n;
          const k1 = rl(), k2 = rl();
          const off = (k1 - 0.5) * w;
          dots.push({
            p: lerp(a[1], b[1], t) + off * 0.12, w: lerp(a[0], b[0], t) + off,
            tone: t < 0.4 ? SC.coral : (k2 < 0.55 ? SC.coral : SC.blush),
            rr: lerp(r0, r1, (j + t) / 4) + 0.0012 * k2, ph: k2 * TAU, a: 0.9,
          });
        }
      }
    };
    addChain(pts, 0.0070, 0.0042, 0.015);
    // 关节圆点
    for (let j = 1; j < pts.length; j++) dots.push({ p: pts[j][1], w: pts[j][0], tone: SC.blush, rr: 0.0065, ph: j * 1.3, a: 0.95 });
    // 小螯（前两对）
    if (i < 2) {
      const tip = pts[pts.length - 1];
      const fw = [tip[0] + 0.032, tip[1] + 0.020], bk = [tip[0] - 0.006, tip[1] + 0.036];
      addChain([tip, fw], 0.0048, 0.0038, 0.010);
      addChain([tip, bk], 0.0048, 0.0038, 0.010);
    }
    legs.push({ i, s, v: H(s) * 0.86, base: 0.06, ph: i * 0.9, dots });
  }

  // ── ⑦ 游泳足（5 对）：腹下的桨，每只两根叶片
  const pleos = [];
  const rp = rng(3471);
  const PLEO_S = [0.462, 0.536, 0.610, 0.684, 0.758];
  for (let i = 0; i < 5; i++) {
    const s = PLEO_S[i];
    const dots = [];
    const ped = 0.050;
    // 柄
    for (let q = 0; q <= 1; q += 0.16) {
      const k = rp();
      dots.push({ p: q * ped, w: (k - 0.5) * 0.012, tone: SC.coral, rr: 0.0062 + 0.0016 * k, ph: k * TAU, a: 0.9 });
    }
    const L = 0.195 + 0.012 * Math.sin(i * 1.1 + 0.4);
    leafInto(dots, 0, ped, -0.30, L, 0.035, rp, {
      step: 0.0115, toneDark: SC.coral, toneMain: SC.coral, toneEdge: SC.blush, rr: 0.0056, a: 0.86,
    });
    leafInto(dots, 0, ped, 0.34, L * 0.92, 0.031, rp, {
      step: 0.0115, toneDark: SC.coral, toneMain: SC.blush, toneEdge: SC.blush, rr: 0.0054, a: 0.82,
    });
    pleos.push({ i, s, v: H(s) * 0.88, base: 0.04, ph: i * 0.9, dots });
  }

  // ── ⑧ 尾扇：尾节 + 两对尾肢（叶片）
  const tail = [];
  const rt = rng(3481);
  const TAIL_DEFS = [
    { ang: 0.0, L: 0.215, W: 0.030, dk: SC.red, mn: SC.redHi, ed: SC.coral, rr: 0.0062, a: 0.96 },
    { ang: 0.31, L: 0.235, W: 0.043, dk: SC.red, mn: SC.redHi, ed: SC.coral, rr: 0.0060, a: 0.92 },
    { ang: -0.31, L: 0.235, W: 0.043, dk: SC.red, mn: SC.redHi, ed: SC.coral, rr: 0.0060, a: 0.92 },
    { ang: 0.62, L: 0.262, W: 0.049, dk: SC.red, mn: SC.coral, ed: SC.blush, rr: 0.0060, a: 0.88 },
    { ang: -0.62, L: 0.262, W: 0.049, dk: SC.red, mn: SC.coral, ed: SC.blush, rr: 0.0060, a: 0.88 },
  ];
  TAIL_DEFS.forEach((b, bi) => {
    const dots = [];
    leafInto(dots, 0, 0, 0, b.L, b.W, rt, {
      step: 0.0115, toneDark: b.dk, toneMain: b.mn, toneEdge: b.ed, rr: b.rr, a: b.a,
      soil: (p) => [0.90 + 0.09 * (p / b.L), 0],
    });
    tail.push({ ang: b.ang, dots, ph: bi * 0.7, bi });
  });

  // ── ⑨ 发光器：腹面一排冰青小灯
  const photo = [];
  for (let i = 0; i < 6; i++) {
    const s = 0.475 + 0.068 * i;
    photo.push({ s, v: H(s) * 0.84, ph: i * 0.75 });
  }
  photo.push({ s: 0.125, v: H(0.125) * 0.62, ph: 2.4 });   // 眼后一枚

  _data = { body, segs, rostrum, eye, antennae, scale, legs, pleos, tail, photo };
  return _data;
}

// ════════════════════════════════════════════════════════════════
//  绘制：在 (x, y) 画一只虾，R = 体长的一半（像素）
//  o: { enter 0..1, bend, tilt, alpha, time, pleoPhase, pleoAmp, glow }
// ════════════════════════════════════════════════════════════════
export function drawShrimp(ctx, x, y, R, o = {}) {
  const enter = clamp(o.enter ?? 1);
  if (enter <= 0.0001) return;
  const a0 = o.alpha ?? 1;
  if (a0 <= 0.001) return;
  const t = o.time ?? 0;
  const D = getShrimpData();
  const ax = buildAxis(o.bend ?? 0.15);
  const pleoAmp = o.pleoAmp ?? 1;
  const pleoPhase = o.pleoPhase ?? 0;
  const glow = o.glow ?? 1;
  const prevAlpha = ctx.globalAlpha;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(o.tilt ?? 0);
  ctx.scale(R, R);
  ctx.globalAlpha = 1;

  const eOf = (d, dly = d.dly ?? (d.s !== undefined ? 0.02 + 0.55 * ss(clamp(d.s)) : 0)) => {
    const e = clamp((enter - dly * 0.45) / 0.5); return e <= 0 ? 0 : ss(e);
  };
  const put = (px, py, rr, tone, a) => {
    ctx.globalAlpha = clamp(a);
    ctx.fillStyle = tone;
    ctx.fillRect(px - rr, py - rr, rr * 2, rr * 2);
  };

  // 1) 步足
  for (const leg of D.legs) {
    const [bx, by, phi] = bp(leg.s, leg.v, ax);
    const th = leg.base + 0.05 * Math.sin(t * 1.25 + leg.ph) + 0.16 * (o.flick ?? 0);
    const F = [Math.cos(phi), -Math.sin(phi)], N = [Math.sin(phi), Math.cos(phi)];
    const Ld = [Math.sin(th) * F[0] + Math.cos(th) * N[0], Math.sin(th) * F[1] + Math.cos(th) * N[1]];
    const Lr = [Math.cos(th) * F[0] - Math.sin(th) * N[0], Math.cos(th) * F[1] - Math.sin(th) * N[1]];
    for (const d of leg.dots) {
      const ek = eOf(d, 0.05 + 0.5 * ss(leg.s)); if (!ek) continue;
      const out = (1 - ek) * 0.35;
      const px = bx + (d.p + out) * Ld[0] + d.w * Lr[0];
      const py = by + (d.p + out) * Ld[1] + d.w * Lr[1];
      put(px, py, d.rr, d.tone, a0 * d.a * (0.84 + 0.16 * Math.sin(t * 1.7 + d.ph)) * (0.1 + 0.9 * ek));
    }
  }

  // 2) 游泳足
  for (const p of D.pleos) {
    const [bx, by, phi] = bp(p.s, p.v, ax);
    const beat = Math.sin(pleoPhase - p.i * 0.95);
    const th = p.base + beat * 0.62 * pleoAmp - 0.28 * (o.flick ?? 0);
    const F = [Math.cos(phi), -Math.sin(phi)], N = [Math.sin(phi), Math.cos(phi)];
    const Ld = [Math.sin(th) * F[0] + Math.cos(th) * N[0], Math.sin(th) * F[1] + Math.cos(th) * N[1]];
    const Lr = [Math.cos(th) * F[0] - Math.sin(th) * N[0], Math.cos(th) * F[1] - Math.sin(th) * N[1]];
    for (const d of p.dots) {
      const ek = eOf(d, 0.05 + 0.5 * ss(p.s)); if (!ek) continue;
      const out = (1 - ek) * 0.3;
      const px = bx + (d.p + out) * Ld[0] + d.w * Lr[0];
      const py = by + (d.p + out) * Ld[1] + d.w * Lr[1];
      put(px, py, d.rr, d.tone, a0 * d.a * (0.84 + 0.16 * Math.sin(t * 1.7 + d.ph)) * (0.1 + 0.9 * ek));
    }
  }

  // 3) 尾扇（绕尾柄，随 bend）
  {
    const [bx, by, phi] = bp(0.895, 0, ax);
    const Tx = -Math.cos(phi), Ty = Math.sin(phi);
    for (const blade of D.tail) {
      const ca = Math.cos(blade.ang), sa = Math.sin(blade.ang);
      const dx = Tx * ca - Ty * sa, dy = Tx * sa + Ty * ca;
      const px2 = dy, py2 = -dx;
      for (const d of blade.dots) {
        const ek = eOf(d); if (!ek) continue;
        const out = (1 - ek) * 0.4;
        const px = bx + (d.p + out) * dx + d.w * px2;
        const py = by + (d.p + out) * dy + d.w * py2;
        put(px, py, d.rr, d.tone, a0 * d.a * (0.84 + 0.16 * Math.sin(t * 1.7 + d.ph)) * (0.1 + 0.9 * ek));
      }
    }
  }

  // 4) 体表 + 节缝
  for (const d of D.body) {
    const ek = eOf(d); if (!ek) continue;
    const out = (1 - ek) * 0.5;
    const [px, py] = bp(d.s, d.v, ax);
    const sgn = d.v >= 0 ? 1 : -1;
    put(px + out * sgn * 0.4, py + out * 0.5, d.rr, d.tone, a0 * (0.84 + 0.16 * Math.sin(t * 1.3 + d.ph)) * (0.1 + 0.9 * ek));
  }
  for (const d of D.segs) {
    const ek = eOf(d); if (!ek) continue;
    const [px, py] = bp(d.s, d.v, ax);
    put(px, py, d.rr, d.tone, a0 * (d.a ?? 1) * (0.88 + 0.12 * Math.sin(t * 1.3 + d.ph)) * (0.1 + 0.9 * ek));
  }

  // 5) 额剑
  for (const d of D.rostrum) {
    const ek = eOf(d); if (!ek) continue;
    put(d.x, d.y, d.rr, d.tone, a0 * (0.86 + 0.14 * Math.sin(t * 1.5 + d.ph)) * (0.1 + 0.9 * ek));
  }

  // 6) 复眼
  for (const d of D.eye) {
    const ek = eOf(d); if (!ek) continue;
    put(d.x, d.y, d.rr, d.tone, a0 * (0.9 + 0.1 * Math.sin(t * 1.1 + d.ph)) * (0.1 + 0.9 * ek));
  }

  // 7) 触角鳞片 + 触角鞭
  for (const d of D.scale) {
    const ek = eOf(d, 0.06); if (!ek) continue;
    put(d.p, d.w, d.rr, d.tone, a0 * (d.a ?? 1) * (0.84 + 0.16 * Math.sin(t * 1.6 + d.ph)) * (0.1 + 0.9 * ek));
  }
  for (const rows of D.antennae) {
    for (const d of rows) {
      const ek = eOf(d); if (!ek) continue;
      const q = d.q;
      const sw = d.amp * Math.pow(q, 1.25) * Math.sin(t * d.freq + d.wph + q * 4.2);
      const px = d.x + d.nx * sw, py = d.y + d.ny * sw;
      put(px, py, d.rr, d.tone, a0 * d.a * (0.84 + 0.16 * Math.sin(t * 1.7 + d.ph)) * (0.1 + 0.9 * ek));
    }
  }

  // 8) 发光器：冰青小灯 + 很淡的光晕（平涂方块）
  for (const p of D.photo) {
    const pulse = 0.55 + 0.45 * Math.sin(t * 2.4 - p.ph);
    const [px, py] = bp(p.s, p.v, ax);
    const ek = clamp((enter - 0.40) / 0.5);
    if (ek <= 0) continue;
    put(px, py, 0.020, SC.glow, a0 * glow * 0.14 * pulse * ek);
    put(px, py, 0.0085, SC.glow, a0 * glow * 0.95 * pulse * ek);
  }

  ctx.restore();
  ctx.globalAlpha = prevAlpha;
}
