// ════════════════════════════════════════════════════════════════
//  深海巡游 · 小卡（wide 1920×1080 · 16 s）
//  参考小红书 Limns 的浅色三卡 UI 动效：
//    · 浅灰蓝底 + 三张竖版圆角白卡（插图区 + 标题 / 说明 / 箭头链接）
//    · 插图里有一串躺在地面上的「点阵大数字」，互动时解散重排成新数值
//    · 开头从白场淡入、插图斜向揭开；光标进场 → 悬停链接 → 点击 → 数值重排；结尾淡出到白
//  内容换成我们的「深海巡游」三件东西：
//    卡 1 遥测鳐 + 声呐环  卡 2 双髻鲨 + 极光光柱  卡 3 六芒星魔法阵
// ════════════════════════════════════════════════════════════════
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, inOut, TAU, rgba, outCubic, inCubic } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { createRay, drawRay, CONFIG as RAY_CFG } from './ray.js';
import { createShark, drawShark, SHARK } from './shark.js';

// ── 版式（中文 s 由参考 1280×720 的版式 ×1.5 得到）
const CARD_X0 = 67, CARD_Y = 57, CARD_W = 576, CARD_H = 966, CARD_GAP = 29, CARD_R = 34;
const ILL_H = 760;                       // 插图区高度（卡内局部坐标）
const FADE0 = 592, FADE1 = 746;          // 插图底部渐隐到白的区间
const TX = 40;                           // 文字左边距
const TITLE_Y = 760, DESC_Y = 804, DESC_LH = 32, LINK_Y = 892;

const SANS = '"IBM Plex Sans", "Helvetica Neue", Arial, sans-serif';
const F_TITLE = `700 42px ${SANS}`;
const F_DESC = `400 22px ${SANS}`;
const F_LINK = `600 22px ${SANS}`;

const INK = '#33383E';
const TXT = '#12161C';
const TXT2 = 'rgba(52, 62, 78, 0.60)';

// ── 三张卡
const CARDS = [
  {
    key: 'ray', gy: 0.44, numPos: { x: 24, z: 34 },
    title: '循着声呐巡游',
    desc: ['遥测鳐贴着海床的声呐环转圈，', '每轮拍动 16 次，深度走完 1200 m。'],
    link: '看它绕一圈', numA: '0000m', numB: '1200m',
  },
  {
    key: 'shark', gy: 0.50, numPos: { x: 20, z: 46 },
    title: '绕着极光往上',
    desc: ['双髻鲨贴着极光柱螺旋上升，', '头翼探进弯里，摆尾每轮 8 次。'],
    link: '让它游上去', numA: '0.00Hz', numB: '0.50Hz',
  },
  {
    key: 'array', gy: 0.42, numPos: { x: 22, z: 44 },
    title: '从六芒星阵开始',
    desc: ['六芒星魔法阵在地面展开旋转，', '冷色光帘从阵心直冲到顶端。'],
    link: '点亮光柱', numA: '00.0s', numB: '16.0s',
  },
];

// ── 时间轴（16 s）
const T = ACTS.结束;
const TL = {
  fadeIn: 0.5,
  cardIn0: 0.05, cardInDur: 0.7, cardInStagger: 0.08,
  reveal0: 0.35, revealStagger: 0.25, revealDur: 0.8,
  text0: 0.95, textStagger: 0.12, textDur: 0.45,
  num0: 1.5, numStagger: 0.15, numDur: 0.75,
  curIn: 5.9, curTo1: 6.65,
  hov1: 6.75, click1: 7.1,
  morph0: 7.25, morphStagger: 0.12, dissolveDur: 0.3, reformDur: 0.72,
  curTo2a: 10.5, curTo2b: 11.15, hov2: 11.25, click2: 11.55,
  curAway: 12.35, curOut0: 13.2, curOut1: 13.9,
  fadeOut0: 14.4, fadeOut1: 15.95,
};

const cardX = k => CARD_X0 + k * (CARD_W + CARD_GAP);
const sstep = x => x * x * (3 - 2 * x);

// 圆角矩形路径
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

// 斜向揭开的半平面裁剪：f(x,y) = x/w − y/h ≤ c，从左下往右上
function clipReveal(c, w, h, p) {
  const cc = -1.04 + 2.08 * p;
  const pts = [[0, 0], [w, 0], [w, h], [0, h]];
  const f = ([x, y]) => x / w - y / h - cc;
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const fa = f(a), fb = f(b);
    if (fa <= 0) out.push(a);
    if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) {
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  if (out.length < 3) return false;
  c.beginPath();
  out.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.clip();
  return true;
}

// 大数字点阵：把文本栅格化后取样，每个点落在等距地面上
const NUM_COLS = [P.blue, P.blue, P.blue, P.blue2, P.blue2, P.blue3];
function textDots(text, seed, fontPx = 132, step = 7, worldPerPx = 0.25) {
  const cv = document.createElement('canvas');
  const c = cv.getContext('2d', { willReadFrequently: true });
  const font = `800 ${fontPx}px ${SANS}`;
  c.font = font;
  const tw = Math.ceil(c.measureText(text).width);
  const cw = tw + 36, ch = Math.ceil(fontPx * 1.2);
  cv.width = cw; cv.height = ch;
  c.font = font; c.fillStyle = '#000'; c.textBaseline = 'middle'; c.textAlign = 'left';
  c.fillText(text, 18, ch / 2);
  const d = c.getImageData(0, 0, cw, ch).data;
  const r = rng(seed);
  const dots = [];
  for (let y = 0; y < ch; y += step) {
    for (let x = 0; x < cw; x += step) {
      if (d[(y * cw + x) * 4 + 3] > 128) {
        const ang = r() * TAU, dist = 5 + r() * 15;
        dots.push({
          u: (x - cw / 2 + (r() - 0.5) * 1.6) * worldPerPx,
          v: (y - ch / 2 + (r() - 0.5) * 1.6) * worldPerPx,
          k: r(),                                   // 错峰：0..1
          a: 0.42 + r() * 0.5,
          s: 2.4 + r() * 2.0,
          dx: Math.cos(ang) * dist, dz: Math.sin(ang) * dist,
          col: NUM_COLS[Math.floor(r() * NUM_COLS.length)],
        });
      }
    }
  }
  return { dots, width: cw * worldPerPx };
}

// 地面等距圆（给魔法阵 / 声呐环用）
function isoCirclePath(c, iso, rad, rot = 0, n = 96) {
  c.beginPath();
  for (let i = 0; i <= n; i++) {
    const th = rot + (i / n) * TAU;
    const [x, y] = iso(Math.cos(th) * rad, 0, Math.sin(th) * rad);
    i ? c.lineTo(x, y) : c.moveTo(x, y);
  }
  c.closePath();
}

// 六芒星魔法阵（单色墨线；参数化，可画在任意位置 / 半径）
const GLYPHS = [
  [[[-0.32, -0.5], [0, 0.5], [0.32, -0.5]], [[-0.18, -0.12], [0.18, -0.12]]],
  [[[-0.3, 0.5], [-0.3, -0.5], [0.3, -0.5]], [[-0.3, 0.02], [0.16, 0.02]]],
  [[[-0.3, 0.5], [0.3, -0.5]], [[0.3, 0.5], [-0.3, -0.5]]],
  [[[0, 0.5], [0.32, 0], [0, -0.5], [-0.32, 0], [0, 0.5]]],
  [[[-0.3, 0.5], [0.3, 0.5]], [[0, 0.5], [0, -0.5]], [[-0.18, -0.5], [0.18, -0.5]]],
  [[[-0.3, 0.5], [0, 0], [0.3, 0.5]], [[0, 0], [0, -0.5]]],
  [[[-0.3, 0.5], [-0.3, -0.5]], [[0.3, 0.5], [0.3, -0.5]], [[-0.3, 0], [0.3, 0]]],
  [[[-0.3, 0.5], [0.3, 0.5], [-0.3, -0.5], [0.3, -0.5]]],
];

function drawMandala(c, iso, u, cx, cy, R, a, alpha = 1) {
  const lw = Math.max(0.85, 0.15 * u);
  const P2 = (rad, th) => iso(Math.cos(th) * rad, 0, Math.sin(th) * rad);
  const circle = (rad, rot = 0) => isoCirclePath(c, iso, rad, rot);
  const poly = pts => {
    c.beginPath();
    pts.forEach(([rad, th], i) => { const [x, y] = P2(rad, th); i ? c.lineTo(x, y) : c.moveTo(x, y); });
    c.closePath(); c.stroke();
  };

  c.save();
  c.translate(cx, cy); c.scale(R / 40, R / 40); c.translate(-cx, -cy);
  c.strokeStyle = INK; c.fillStyle = INK;
  c.lineCap = 'round'; c.lineJoin = 'round';
  const R0 = 40;

  c.lineWidth = lw * 1.9; c.globalAlpha = 0.62 * alpha; circle(R0); c.stroke();
  c.lineWidth = lw * 0.9; c.globalAlpha = 0.36 * alpha; circle(R0 * 0.952); c.stroke();

  for (let i = 0; i < 72; i++) {
    const th = a + (i / 72) * TAU, long = i % 6 === 0;
    const [x0, y0] = P2(R0 * 0.952, th), [x1, y1] = P2(R0 * (long ? 0.915 : 0.932), th);
    c.lineWidth = lw * 0.8; c.globalAlpha = (long ? 0.58 : 0.34) * alpha;
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  }

  {
    const NR = 32, r0 = R0 * 0.862, hs = R0 * 0.048, ws = R0 * 0.032;
    c.lineWidth = lw * 0.95; c.globalAlpha = 0.6 * alpha;
    for (let i = 0; i < NR; i++) {
      const th = -a + (i / NR) * TAU;
      const er = [Math.cos(th), Math.sin(th)], et = [-Math.sin(th), Math.cos(th)];
      for (const line of GLYPHS[i % GLYPHS.length]) {
        c.beginPath();
        line.forEach(([gx, gy], j) => {
          const rad = r0 + gy * hs;
          const [x, y] = iso(er[0] * rad + et[0] * gx * ws, 0, er[1] * rad + et[1] * gx * ws);
          j ? c.lineTo(x, y) : c.moveTo(x, y);
        });
        c.stroke();
      }
    }
  }

  c.lineWidth = lw * 1.2; c.globalAlpha = 0.5 * alpha; circle(R0 * 0.79); c.stroke();

  {
    const rH = R0 * 0.752, rot = a + Math.PI / 2;
    c.lineWidth = lw * 1.6; c.globalAlpha = 0.62 * alpha;
    poly([[rH, rot], [rH, rot + TAU / 3], [rH, rot + 2 * TAU / 3]]);
    poly([[rH, rot + Math.PI / 3], [rH, rot + Math.PI], [rH, rot + Math.PI + TAU / 3]]);
  }
  {
    const rH = R0 * 0.752, rot = a + Math.PI / 2;
    c.lineWidth = lw * 1.1; c.globalAlpha = 0.55 * alpha;
    for (let i = 0; i < 6; i++) {
      const th = rot + i * TAU / 6;
      const [vx, vz] = [Math.cos(th) * rH, Math.sin(th) * rH];
      const rr0 = R0 * 0.040;
      c.beginPath();
      for (let j = 0; j <= 20; j++) {
        const t2 = (j / 20) * TAU;
        const [x, y] = iso(vx + Math.cos(t2) * rr0, 0, vz + Math.sin(t2) * rr0);
        j ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      c.closePath(); c.stroke();
    }
  }

  c.lineWidth = lw * 1.0; c.globalAlpha = 0.35 * alpha; circle(R0 * 0.652); c.stroke();

  {
    const rS = R0 * 0.36, rot = -a * 2;
    c.lineWidth = lw * 1.3; c.globalAlpha = 0.55 * alpha;
    poly([[rS, rot], [rS, rot + TAU / 3], [rS, rot + 2 * TAU / 3]]);
    poly([[rS, rot + Math.PI / 3], [rS, rot + Math.PI], [rS, rot + Math.PI + TAU / 3]]);
    c.lineWidth = lw * 0.9; c.globalAlpha = 0.35 * alpha; circle(R0 * 0.40); c.stroke();
  }

  c.lineWidth = lw * 1.4; c.globalAlpha = 0.6 * alpha; circle(R0 * 0.135); c.stroke();
  c.globalAlpha = 0.7 * alpha;
  c.beginPath(); c.arc(cx, cy, R0 * 0.030 * u * 1.2, 0, TAU); c.fill();
  c.restore();
  c.globalAlpha = 1;
}

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;      // 1920 × 1080

  const ray = createRay(RAY_CFG);
  const shark = createShark(SHARK);

  // 每张卡自己的等距投影（局部 576×760 → u = 4）
  const isos = CARDS.map(card => createIso(CARD_W, ILL_H, { originX: 0.5, originY: card.gy }));

  // 大数字点阵（A = 初始 0 值，B = 点击后的值）
  const nums = CARDS.map((card, k) => ({
    a: textDots(card.numA, 1100 + k * 2),
    b: textDots(card.numB, 1101 + k * 2),
  }));

  // 量一下链接文字宽度（画箭头 / 下划线 / 光标定位用）
  ctx.save(); ctx.font = F_LINK;
  const links = CARDS.map((card, k) => ({ x: cardX(k) + TX, y: CARD_Y + LINK_Y, w: ctx.measureText(card.link).width }));
  ctx.restore();
  const linkPt = k => ({ x: links[k].x + links[k].w * 0.6, y: links[k].y - 10 });

  // ── 极光光柱（卡 2 用；参数按卡片比例缩放）
  const PIL = { cx: 288, baseY: isos[1].OY, h: isos[1].OY + 140 };
  const AURORA = [
    { x0: -17, sw: 7, cyc: 2, ph: 0.0, kY: 5.0, w: 12, col: '#3DDBD9', a: 0.32, kB: 6.0, cb: 1, pb: 0.4 },
    { x0: -12, sw: 10, cyc: 3, ph: 1.7, kY: 5.8, w: 10, col: '#33B1FF', a: 0.32, kB: 7.0, cb: 2, pb: 1.9 },
    { x0: -6, sw: 9, cyc: 2, ph: 0.6, kY: 4.4, w: 13, col: '#4589FF', a: 0.32, kB: 5.4, cb: 1, pb: 3.0 },
    { x0: -1, sw: 11, cyc: 3, ph: 3.1, kY: 6.2, w: 11, col: '#5B7CFF', a: 0.30, kB: 7.4, cb: 2, pb: 0.8 },
    { x0: 4, sw: 9, cyc: 2, ph: 2.2, kY: 4.8, w: 12, col: '#6F6BFF', a: 0.30, kB: 6.2, cb: 1, pb: 4.1 },
    { x0: 9, sw: 8, cyc: 3, ph: 4.4, kY: 5.4, w: 11, col: '#8A3FFC', a: 0.30, kB: 6.8, cb: 2, pb: 2.6 },
    { x0: 15, sw: 7, cyc: 2, ph: 5.2, kY: 6.6, w: 10, col: '#82CFFF', a: 0.28, kB: 8.0, cb: 1, pb: 5.0 },
    { x0: 18, sw: 6, cyc: 3, ph: 1.1, kY: 5.6, w: 9, col: '#BE95FF', a: 0.28, kB: 7.0, cb: 2, pb: 3.6 },
  ];
  const PIL_ENV = v => v < 0.12 ? 1 - 0.15 * (v / 0.12)
    : v < 0.5 ? 0.85 - 0.30 * (v - 0.12) / 0.38
    : v < 0.82 ? 0.55 - 0.27 * (v - 0.5) / 0.32
    : 0.28 * (1 - (v - 0.82) / 0.18);

  function ribbonPath(rb, tt, wMul) {
    const a = (tt / T) * TAU;
    const N = 26;
    const xs = new Float32Array(N + 1), ws = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) {
      const v = i / N;
      const sway = Math.sin(rb.kY * v - a * rb.cyc + rb.ph);
      xs[i] = PIL.cx + rb.x0 * (1 - 0.25 * v) + rb.sw * (0.25 + 0.75 * v) * sway;
      ws[i] = rb.w * (0.70 + 0.55 * v) * wMul;
    }
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const y = PIL.baseY - (i / N) * PIL.h;
      i ? ctx.lineTo(xs[i] - ws[i] / 2, y) : ctx.moveTo(xs[i] - ws[i] / 2, y);
    }
    for (let i = N; i >= 0; i--) ctx.lineTo(xs[i] + ws[i] / 2, PIL.baseY - (i / N) * PIL.h);
    ctx.closePath();
  }

  function drawPillar(tt, boost = 1) {
    const a = (tt / T) * TAU;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, CARD_W, PIL.baseY); ctx.clip();
    const NS = 16;
    for (const rb of AURORA) {
      const g = ctx.createLinearGradient(0, PIL.baseY, 0, PIL.baseY - PIL.h);
      for (let j = 0; j <= NS; j++) {
        const v = j / NS;
        const flow = 0.60 + 0.40 * Math.sin(rb.kB * v - a * rb.cb + rb.pb);
        g.addColorStop(v, rgba(rb.col, Math.min(1, rb.a * boost * PIL_ENV(v) * flow)));
      }
      ctx.fillStyle = g;
      for (const [wm, fm] of [[1.0, 0.5], [0.55, 0.75], [0.25, 1.0]]) {
        ribbonPath(rb, tt, wm);
        ctx.globalAlpha = fm;
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    const cg = ctx.createLinearGradient(0, PIL.baseY, 0, PIL.baseY - PIL.h);
    cg.addColorStop(0, 'rgba(255,255,255,0.92)');
    cg.addColorStop(0.45, 'rgba(255,255,255,0.55)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cg;
    const cw = 6;
    const xc = PIL.cx + 3 * Math.sin(a * 2 + 1.1);
    const xt = PIL.cx + 6 * Math.sin(a * 2 + 1.1 + 3.4);
    ctx.beginPath();
    ctx.moveTo(xc - cw / 2, PIL.baseY); ctx.lineTo(xc + cw / 2, PIL.baseY);
    ctx.lineTo(xt + cw * 0.3, PIL.baseY - PIL.h); ctx.lineTo(xt - cw * 0.3, PIL.baseY - PIL.h);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // 上升光点
  const rndS = rng(132);
  const SPARK_COL = ['#3DDBD9', '#33B1FF', '#4589FF', '#7C6BFF', '#BE95FF', '#82CFFF'];
  const sparks = Array.from({ length: 30 }, () => ({
    x: (rndS() - 0.5) * 70, ph: rndS(), cyc: 1 + Math.floor(rndS() * 2),
    s: 1.4 + rndS() * 2.4, col: SPARK_COL[Math.floor(rndS() * SPARK_COL.length)],
    a: 0.5 + rndS() * 0.5, sw: 4 + rndS() * 9,
  }));
  function drawSparks(tt) {
    const a = (tt / T) * TAU;
    for (const s of sparks) {
      const p = (s.ph + (tt / T) * s.cyc) % 1;
      const y = PIL.baseY - p * PIL.h;
      const x = PIL.cx + s.x + s.sw * Math.sin(a * s.cyc + s.ph * TAU);
      ctx.globalAlpha = clamp(s.a * Math.min(1, p * 8) * (1 - p) * 1.5);
      ctx.fillStyle = s.col;
      ctx.fillRect(x - s.s / 2, y - s.s / 2, s.s, s.s);
    }
    ctx.globalAlpha = 1;
  }

  // ── 遥测鳐姿态（卡 1：绕声呐环 2 圈）
  const RAYP = { R: 20, alt: 30 };
  function rayPose(tt) {
    const a = (tt / T) * TAU;
    const th = 0.9 + a * 2;
    return {
      x: Math.cos(th) * RAYP.R, z: Math.sin(th) * RAYP.R,
      alt: RAYP.alt + Math.sin(a * 2 + 0.4) * 1.8,
      yaw: th + Math.PI / 2,
      pitch: 0.02 + Math.sin(a * 2 + 0.4) * 0.025,
      roll: 0.18 + Math.sin(a * 2 + 0.9) * 0.04,
      amp: 0.62 + 0.24 * Math.sin(a * 2 + 0.6),
      curl: 0, curlSide: -1,
      phase: TAU * 16 * (tt / T),
      breathe: 1 + Math.sin(a * 2 + 0.5) * 0.008,
    };
  }

  // ── 双髻鲨姿态（卡 2：绕光柱 2 圈螺旋上升，从插图底部外到顶部外）
  const SHK = { R: 22, alt0: -70, alt1: 130, th0: 0.9 + Math.PI, laps: 2, t0: 0.3, t1: 15.6 };
  const SHARK_BEND = 0.37;
  function sharkPose(tt) {
    const { iso } = isos[1];
    const uu = clamp((tt - SHK.t0) / (SHK.t1 - SHK.t0));
    const th = SHK.th0 + (tt / T) * TAU * SHK.laps;
    const alt = lerp(SHK.alt0, SHK.alt1, uu);
    const R = SHK.R * (1.08 - 0.16 * uu);
    const Rf = R / SHARK_BEND;
    const r0x = Math.cos(th), r0z = Math.sin(th), t0x = -r0z, t0z = r0x;
    const lead = 0.34 + 0.07 * Math.sin(th + 0.5);
    const bank = 0.24 + 0.05 * Math.sin(th + 1.1);
    const vh = SHK.R * SHK.laps * TAU / T;
    const vz = (SHK.alt1 - SHK.alt0) / (SHK.t1 - SHK.t0);
    const climb = Math.atan2(vz, vh) * 0.36;
    const cp = Math.cos(climb), sp = Math.sin(climb);
    const cyw = Math.cos(lead), syw = Math.sin(lead);
    const cb = Math.cos(bank), sb = Math.sin(bank);
    const place = (ax, z, h) => {
      const axp = ax * cp - h * sp;
      const hp = ax * sp + h * cp;
      const hb = hp * cb - z * sb;
      const zb = hp * sb + z * cb;
      const d = axp / Rf;
      const rr = Rf - zb;
      const vr = -Rf + rr * Math.cos(d), vt = rr * Math.sin(d);
      const pr = vr * cyw - vt * syw, pt = vr * syw + vt * cyw;
      return iso(R * r0x + pr * r0x + pt * t0x, alt + hb, R * r0z + pr * r0z + pt * t0z);
    };
    const depth = R * (Math.cos(th) + Math.sin(th));
    return { phase: TAU * 8 * (tt / T), place, depth };
  }

  // ── 共享的插图小件
  const TINTS = [
    ['rgba(196,222,255,0.78)', 'rgba(228,240,254,0.34)'],
    ['rgba(190,230,248,0.74)', 'rgba(226,244,252,0.32)'],
    ['rgba(214,208,255,0.72)', 'rgba(236,232,254,0.32)'],
  ];
  function tintBg(k) {
    const g = ctx.createLinearGradient(0, 0, 0, ILL_H);
    g.addColorStop(0, TINTS[k][0]);
    g.addColorStop(0.60, TINTS[k][1]);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, CARD_W, ILL_H);
  }

  function drawDots(iso, num, tx, tz, form, alpha) {
    if (alpha <= 0.002 || form <= 0.001) return;
    for (const d of num.dots) {
      const e = outCubic(clamp(form * 1.25 - d.k * 0.25));
      if (e <= 0.002) continue;
      const [sx, sy] = iso(tx + d.u + d.dx * (1 - e), 0, tz + d.v + d.dz * (1 - e));
      ctx.globalAlpha = clamp(e * d.a * alpha);
      ctx.fillStyle = d.col;
      const s = d.s * (0.55 + 0.45 * e);
      ctx.fillRect(sx - s / 2, sy - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  function drawNum(k, tt) {
    const { iso } = isos[k];
    const pos = CARDS[k].numPos;
    const form0 = outCubic(clamp((tt - TL.num0 - k * TL.numStagger) / TL.numDur));
    const m0 = TL.morph0 + k * TL.morphStagger;
    if (tt < m0) {
      drawDots(iso, nums[k].a, pos.x, pos.z, form0, 1);
    } else {
      const dis = clamp((tt - m0) / TL.dissolveDur);
      const rf = clamp((tt - m0 - TL.dissolveDur * 0.5) / TL.reformDur);
      if (dis < 1) drawDots(iso, nums[k].a, pos.x, pos.z, 1 - outCubic(dis) * 0.999, 1 - inCubic(dis));
      if (rf > 0) drawDots(iso, nums[k].b, pos.x, pos.z, outCubic(rf), 1);
    }
  }

  // 点击脉冲（指数衰减）
  const pulseAt = (tt, tc) => tt >= tc ? Math.exp(-(tt - tc) * 2.4) : 0;

  // ── 卡 1 插图：遥测鳐 + 声呐环
  function drawIllRay(tt) {
    const { iso, u } = isos[0];
    tintBg(0);
    drawIsoGrid(ctx, iso, u, { extent: 50, step: 6, alpha: 0.9 });

    // 声呐环（28 深海巡游的雷达环）
    const path = rad => isoCirclePath(ctx, iso, rad);
    ctx.save();
    ctx.lineWidth = Math.max(0.8, 0.16 * u);
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.5; path(36); ctx.stroke();
    ctx.globalAlpha = 0.3; path(21); ctx.stroke();
    ctx.globalAlpha = 0.36; ctx.setLineDash([2.2 * u, 4.4 * u]); path(28); ctx.stroke(); ctx.setLineDash([]);
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < 36; i++) {
      const th = (i / 36) * TAU, long = i % 3 === 0;
      const r0 = 36, r1 = 36 - (long ? 3.4 : 1.9) * (i % 2 ? 0.6 : 1);
      const [x0, y0] = iso(Math.cos(th) * r0, 0, Math.sin(th) * r0);
      const [x1, y1] = iso(Math.cos(th) * r1, 0, Math.sin(th) * r1);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    // 扫描扇形（整轮一圈）
    const sweep = (tt / T) * TAU, trail = 16;
    for (let i = 0; i < trail; i++) {
      const th = sweep - i * 0.022;
      ctx.globalAlpha = 0.34 * Math.pow(1 - i / trail, 2);
      ctx.lineWidth = Math.max(0.6, 0.16 * u);
      const [x0, y0] = iso(0, 0, 0);
      const [x1, y1] = iso(Math.cos(th) * 36, 0, Math.sin(th) * 36);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // 遥测鳐（点击后鼻尖 → 尾梢扫过一道亮波）
    const pul = clamp((tt - (TL.click1 + 0.1)) / 0.9);
    const Sp = { enter: 1, dotSize: 1, pulse: pul > 0 && pul < 1 ? pul : 0 };
    drawRay(ctx, ray, rayPose(tt), u, Sp, iso);

    drawNum(0, tt);
  }

  // ── 卡 2 插图：双髻鲨 + 极光光柱
  function drawIllShark(tt) {
    const { iso, u } = isos[1];
    tintBg(1);
    drawIsoGrid(ctx, iso, u, { extent: 50, step: 6, alpha: 0.9 });

    const sh = sharkPose(tt);
    const boost = 1 + 0.5 * pulseAt(tt, TL.click1);
    if (sh.depth < 0) drawShark(ctx, shark, sh, u);
    drawPillar(tt, boost);
    if (sh.depth >= 0) drawShark(ctx, shark, sh, u);
    drawSparks(tt);

    drawNum(1, tt);
  }

  // ── 卡 3 插图：六芒星魔法阵
  function drawIllArray(tt) {
    const { iso, u, OX, OY } = isos[2];
    tintBg(2);
    drawIsoGrid(ctx, iso, u, { extent: 50, step: 6, alpha: 0.9 });

    const a = (tt / T) * TAU;
    drawMandala(ctx, iso, u, OX, OY, 40, a, 1);

    // 点击脉冲：一圈扩散光环
    for (const tc of [TL.click1, TL.click2]) {
      const p = clamp((tt - tc) / 0.7);
      if (p > 0 && p < 1) {
        ctx.save();
        ctx.strokeStyle = INK; ctx.lineWidth = Math.max(0.8, 0.18 * u);
        ctx.globalAlpha = (1 - p) * (1 - p) * 0.5;
        const rr0 = 40 * (1 + 0.35 * outCubic(p));
        const [cx2, cy2] = iso(Math.cos(0) * 0, 0, 0); // 中心点（屏幕）
        ctx.translate(OX, OY); ctx.scale(rr0 / 40, rr0 / 40); ctx.translate(-OX, -OY);
        isoCirclePath(ctx, iso, 40, a);
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = INK; ctx.lineWidth = Math.max(0.8, 0.18 * u);
        ctx.globalAlpha = (1 - p) * (1 - p) * 0.5;
        ctx.translate(OX, OY); ctx.scale(rr0 / 40, rr0 / 40); ctx.translate(-OX, -OY);
        isoCirclePath(ctx, iso, 40, a); ctx.stroke();
        ctx.restore();
      }
    }

    drawNum(2, tt);
  }

  function drawIll(k, tt) {
    if (k === 0) drawIllRay(tt);
    else if (k === 1) drawIllShark(tt);
    else drawIllArray(tt);
  }

  // ── 悬停量 0..1
  const HOV = [[TL.hov1, 8.3], null, [TL.hov2, 12.0]];
  function hoverAt(k, tt) {
    const sp = HOV[k];
    if (!sp) return 0;
    return ss(clamp((tt - sp[0]) / 0.25)) * (1 - ss(clamp((tt - (sp[1] - 0.25)) / 0.25)));
  }

  // ── 卡片
  function drawCard(k, tt) {
    const card = CARDS[k];
    const inP = outCubic(clamp((tt - TL.cardIn0 - k * TL.cardInStagger) / TL.cardInDur));
    if (inP <= 0.001) return;
    const hov = hoverAt(k, tt);

    ctx.save();
    ctx.translate(cardX(k), CARD_Y + (1 - inP) * 26 - 6 * hov);

    // 投影 + 白底
    ctx.save();
    ctx.shadowColor = `rgba(34, 52, 90, ${0.12 + 0.09 * hov})`;
    ctx.shadowBlur = 42 + 20 * hov;
    ctx.shadowOffsetY = 18 + 8 * hov;
    ctx.fillStyle = '#FFFFFF';
    rr(ctx, 0, 0, CARD_W, CARD_H, CARD_R);
    ctx.fill();
    ctx.restore();

    // 插图（圆角裁剪 + 斜向揭开 + 底部渐隐到白）
    const reveal = clamp((tt - TL.reveal0 - k * TL.revealStagger) / TL.revealDur);
    if (reveal > 0.001) {
      ctx.save();
      rr(ctx, 0, 0, CARD_W, CARD_H, CARD_R); ctx.clip();
      rr(ctx, 0, 0, CARD_W, ILL_H, CARD_R); ctx.clip();
      let ok = true;
      if (reveal < 1) ok = clipReveal(ctx, CARD_W, ILL_H, reveal);
      if (ok) drawIll(k, tt);
      ctx.restore();

      // 渐隐到白
      const g = ctx.createLinearGradient(0, FADE0, 0, FADE1);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(255,255,255,1)');
      ctx.fillStyle = g;
      ctx.fillRect(0, FADE0, CARD_W, CARD_H - FADE0);
    }

    // 文字区
    const tP = outCubic(clamp((tt - TL.text0 - k * TL.textStagger) / TL.textDur));
    if (tP > 0.001) {
      const rise = (1 - tP) * 14;
      ctx.save();
      ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
      ctx.font = F_TITLE; ctx.fillStyle = TXT; ctx.globalAlpha = tP;
      ctx.fillText(card.title, TX, TITLE_Y + rise);
      ctx.font = F_DESC; ctx.fillStyle = TXT2; ctx.globalAlpha = tP * 0.95;
      ctx.fillText(card.desc[0], TX, DESC_Y + rise);
      ctx.fillText(card.desc[1], TX, DESC_Y + DESC_LH + rise);

      const lw = links[k].w;
      const lx = TX + 6 * hov;
      ctx.globalAlpha = tP;
      ctx.font = F_LINK; ctx.fillStyle = TXT;
      ctx.fillText(card.link, lx, LINK_Y + rise);
      const ax = lx + lw + 12 + 4 * hov, ay = LINK_Y + rise - 8;
      ctx.strokeStyle = TXT; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + 18, ay);
      ctx.moveTo(ax + 12, ay - 6); ctx.lineTo(ax + 18, ay); ctx.lineTo(ax + 12, ay + 6); ctx.stroke();
      if (hov > 0.01) {
        ctx.globalAlpha = tP * hov;
        ctx.beginPath(); ctx.moveTo(TX, LINK_Y + 12); ctx.lineTo(TX + (lw + 34) * hov, LINK_Y + 12); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // ── 光标 + 点击涟漪
  function cursorState(tt) {
    const l0 = linkPt(0), l2 = linkPt(2);
    const away1 = { x: l0.x + 200, y: l0.y + 96 };
    const away2 = { x: l2.x + 176, y: l2.y + 92 };
    const stops = [
      { t: TL.curIn, p: { x: 1700, y: 1000 } },
      { t: TL.curTo1, p: l0 },            // 6.65 移到链接 1
      { t: 8.45, p: l0 },                 // 停住：悬停 + 点击
      { t: 9.15, p: away1 },              // 移开
      { t: TL.curTo2a, p: away1 },        // 停一会儿
      { t: TL.curTo2b, p: l2 },           // 11.15 移到链接 3
      { t: 11.95, p: l2 },                // 停住：悬停 + 点击
      { t: 12.65, p: away2 },             // 移开
    ];
    let pos = stops[0].p;
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i], b = stops[i + 1];
      if (tt >= b.t) { pos = b.p; continue; }
      if (tt >= a.t) {
        const x = inOut(clamp((tt - a.t) / (b.t - a.t)));
        pos = { x: lerp(a.p.x, b.p.x, x), y: lerp(a.p.y, b.p.y, x) };
        break;
      }
      break;
    }
    if (tt < stops[0].t) return null;
    const alpha = ss(clamp((tt - TL.curIn) / 0.25)) * (1 - ss(clamp((tt - TL.curOut0) / (TL.curOut1 - TL.curOut0))));
    if (alpha <= 0.002) return null;
    const press = Math.max(
      Math.sin(clamp((tt - TL.click1) / 0.24) * Math.PI),
      Math.sin(clamp((tt - TL.click2) / 0.24) * Math.PI),
    );
    return { x: pos.x, y: pos.y, alpha, press };
  }

  function drawCursor(tt) {
    // 点击涟漪（先画，在光标下面）
    for (const tc of [TL.click1, TL.click2]) {
      for (let j = 0; j < 2; j++) {
        const p = (tt - tc - j * 0.09) / 0.55;
        if (p <= 0 || p >= 1) continue;
        const pt = linkPt(tc === TL.click1 ? 0 : 2);
        const r = 8 + 54 * outCubic(p);
        ctx.save();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4 * (1 - p) + 0.6;
        ctx.globalAlpha = (1 - p) * (1 - p) * 0.5;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, r, 0, TAU); ctx.stroke();
        ctx.restore();
      }
    }
    const c = cursorState(tt);
    if (!c) return;
    const s = 1.55 * (1 - 0.14 * c.press);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(s, s);
    ctx.globalAlpha = c.alpha;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, 16.6); ctx.lineTo(4.1, 12.9); ctx.lineTo(6.8, 19.2);
    ctx.lineTo(9.5, 18.0); ctx.lineTo(6.8, 11.9); ctx.lineTo(11.6, 11.9); ctx.closePath();
    ctx.shadowColor = 'rgba(10, 20, 40, 0.28)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#14171B'; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1.9; ctx.strokeStyle = '#FFFFFF'; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    const tt = ((t % T) + T) % T;

    // 浅灰蓝底
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#EEF1F6');
    bg.addColorStop(1, '#E2E6EE');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    for (let k = 0; k < 3; k++) drawCard(k, tt);
    drawCursor(tt);

    // 首尾白场
    const fin = 1 - outCubic(clamp(tt / TL.fadeIn));
    const fout = inCubic(clamp((tt - TL.fadeOut0) / (TL.fadeOut1 - TL.fadeOut0)));
    const white = clamp(fin + fout);
    if (white > 0.002) { ctx.fillStyle = `rgba(255,255,255,${white})`; ctx.fillRect(0, 0, W, H); }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  }

  return { render };
}
