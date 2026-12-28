// ════════════════════════════════════════════════════════════════
//  表盘光束（39）· Apple Watch 45mm 屏幕 396×484 @2x = 792×968
//  表盘里循环播放 26 遥测鳐（黑底反色、无骨骼、雷达浅色）
//  舞台画幅：38 同款 #171717 底 880×520 + Apple Watch 样机（assets/watch-frame.png，真实感表壳/表冠/侧键）
//    主体高度对齐 38 的主卡片高 300（880×520 里 300/520），居中 (440, 260)
//  脚本化触控交互：手指（触点圆点）落到表冠上 → 沿表面上下滑动 → 转向驱动 26 的鱼游方向（OPT.steer）
//    全部是 t 的纯函数，可逐帧导出
// ════════════════════════════════════════════════════════════════
import { TAU, rng, lerp } from '../../core/math.js';
import watchFrameUrl from './assets/watch-frame@2x.png';
import { ACTS as ACTS26, createState as createState26, buildTimeline as buildTimeline26 } from '../26-stingray-遥测鳐/timeline.js';
import { createScene as createScene26 } from '../26-stingray-遥测鳐/scene.js';

export const WATCH = {
  w: 792, h: 968,            // 396×484 @2x（Apple Watch 45mm）
  radius: 0.185 * 792,       // 屏幕圆角 ≈ 147（Apple Watch 的大圆角玻璃）
  bezel: 12,                 // 屏幕四周的黑边
  bg: '#04070D',             // 表盘外底色（近黑）
};

// 展示画幅（38 情绪遥测的 stage 880×520，及其他非表盘画幅）：38 同款底色 + 表盘等比缩小居中
export const STAGE = {
  bg: '#171717',             // 与 38 情绪遥测的舞台底一致
  padY: 0.045,               // 上下留白占画高比例
  padX: 0.06,                // 左右留白占画宽比例
  shadow: 'rgba(0,0,0,0.7)',
};

// 封面构图（小红书首图等竖版 / 大画幅）：表盘铺满画面宽度，主体尽量大
export const COVER = {
  bg: '#171717',
  width: 0.92,               // 表体宽 ≤ 画宽 × 0.92
  height: 0.90,              // 表体高 ≤ 画高 × 0.90（3:4 画幅里由宽度先卡住）
  shadow: 'rgba(0,0,0,0.78)',
};

// Apple Watch 样机（assets/watch-frame.png = 1024×1024，透明底 + 绿幕开孔已抠除）
export const FRAME = {
  iw: 1024, ih: 1024,
  body:  { x0: 144, y0: 81, x1: 907, y1: 930 },    // 表体（含表冠、侧键）包围盒
  hole:  { x0: 196, y0: 131, x1: 818, y1: 881 },   // 屏幕开孔
  crown: { x: 888, y: 343 },                       // 表冠中心
  height: 300 / 520,                               // 主体高度占画高 = 38 卡片高 300 / 520
};

// 39 表盘里的航迹：前段同 26 的 ROUTE；14.6s 起在表盘下方做一个 U 形回环（向屏幕右侧绕过去再往上收）
// 用屏幕坐标 (S = X−Z 横向、D = X+Z 纵向) 描述，再换算回世界坐标 X=(D+S)/2、Z=(D−S)/2
const sdSD = (s, d, alt) => [(d + s) / 2, (d - s) / 2, alt];
const ROUTE_LOOP = (() => {
  const P = { t0: 14.6, t1: 19.0, tE: 24.0, S0: -12, A: 22, D0: 80, B: 16, alt0: 36, rec: 24, rise: 60 };
  const tailAt = t => {
    if (t <= P.t0) {                                   // 下潜到 U 起点
      const f = (P.t0 - t) / (P.t0 - 10);
      return {
        S: P.S0 - (P.S0 + 16) * Math.pow(f, 1.6),
        D: P.D0 - (P.D0 - 44) * Math.pow(f, 1.6),
        alt: P.alt0 + (56 - P.alt0) * Math.pow(f, 1.2),
      };
    }
    if (t <= P.t1) {                                   // U 形半圆：S 从 S0 → S0+2A，D 先到 D0+B 再回 D0
      const f = (t - P.t0) / (P.t1 - P.t0), psi = Math.PI * f;
      return { S: P.S0 + P.A * (1 - Math.cos(psi)), D: P.D0 + P.B * Math.sin(psi), alt: P.alt0 - 3 * Math.sin(psi) };
    }
    const f = (t - P.t1) / (P.tE - P.t1), S1 = P.S0 + 2 * P.A;   // 转完后向上 + 往左上回收
    return {
      S: S1 - P.rec * (1 - Math.pow(1 - f, 1.3)),
      D: P.D0 - P.rise * (1 - Math.pow(1 - f, 1.38)),
      alt: P.alt0 + 3 * f,
    };
  };
  const R = [[0.0, -144, -66, 66], [2.0, -71, -20, 64], [6.0, -25, 3, 61], [10.0, 14, 30, 56]];
  for (let t = 10.4; t <= 23.999; t += 0.4) {
    const q = tailAt(+t.toFixed(2));
    R.push([+t.toFixed(2), ...sdSD(q.S, q.D, q.alt)]);
  }
  const q = tailAt(24);
  R.push([24, ...sdSD(q.S, q.D, q.alt)]);
  return R;
})();

// 39 里 26 画面的覆盖项：去掉鱼骨、雷达改浅色；航迹换成带 U 形回环的 ROUTE_LOOP
export const SCENE26_OPTS = { nobones: true, ring: '#262B33', ringGain: 1.35, route: ROUTE_LOOP };

const clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = (t, a, b) => { const x = clamp01((t - a) / (b - a)); return x * x * (3 - 2 * x); };
const easeIO = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ════════════════════════════════════════════════════════════════
//  脚本化触控（坐标系 = stage 880×520；时间 = 24s 循环内的秒）
//  真实的 Digital Crown：手指贴住表冠圆柱表面上下滑动，靠摩擦带动转动
//  一串动作：轻点 → 下滑(转向+) → 上滑(回中) → 上滑(转向−) → 下滑(回中) → 快速下滑/上滑(轻拨回中)
//  转动量（累计滑动位移）驱动 26 的鱼游方向（OPT.steer），全是 t 的纯函数
// ════════════════════════════════════════════════════════════════
const STAGE_W = 880, STAGE_H = 520;
const P0 = { x: 648, y: 330 };             // 触点进/出场点（右下空白处）
const HALF = 22;                           // 手指在表冠表面滑动的半程（px）→ 全行程 44px
const SCRIPT = {
  fadeIn:  [0.4, 0.8],                     // 触点在右下淡入
  moveIn:  [0.8, 1.5],                     // 移到表冠上端
  moveOut: [11.95, 13.0],                  // 移回右下
  fadeOut: [13.0, 13.6],                   // 淡出
};
// 每次触碰：p 落下、s 滑动（tap 无 s）、u 抬起；y0→y1 是手指在表冠表面的位置（-HALF 上端 → +HALF 下端）
const TAP = { p: [1.65, 1.77], u: [1.77, 1.92], y0: -HALF, y1: -HALF };
const STROKES = [
  { p: [2.20, 2.32], s: [2.32, 3.70], u: [3.70, 3.85], y0: -HALF, y1: HALF },   // ↓ +44 → steer +0.88
  { p: [3.95, 4.07], s: [4.07, 5.45], u: [5.45, 5.60], y0: HALF, y1: -HALF },    // ↑ −44 → 0
  { p: [6.15, 6.27], s: [6.27, 7.65], u: [7.65, 7.80], y0: HALF, y1: -HALF },    // 抬起重定位到底部，↑ −44 → −0.88
  { p: [8.05, 8.17], s: [8.17, 9.55], u: [9.55, 9.70], y0: -HALF, y1: HALF },    // ↓ +44 → 0
  { p: [10.20, 10.30], s: [10.30, 10.80], u: [10.80, 10.90], y0: -HALF, y1: 8 }, // 快速 ↓ +30 → +0.60
  { p: [10.95, 11.05], s: [11.05, 11.55], u: [11.55, 11.70], y0: 8, y1: -HALF }, // 快速 ↑ −30 → 0
];
const EVENTS = [TAP, ...STROKES];

function strokeProg(ev, t) {
  if (!ev.s || t <= ev.s[0]) return 0;
  if (t >= ev.s[1]) return 1;
  return easeIO((t - ev.s[0]) / (ev.s[1] - ev.s[0]));
}
const travelAt = t => STROKES.reduce((a, ev) => a + (ev.y1 - ev.y0) * strokeProg(ev, t), 0);  // 累计滑动位移（px）

// 转向角平滑：临界阻尼弹簧跟随 travelAt（ω = 8.5 rad/s），滑动收尾有不到 0.1s 的柔顺跟随 → 鱼、指针、读数一起丝滑
const S_HZ = 240, S_N = Math.round(ACTS26.结束 * S_HZ) + 1, S_TAB = new Float64Array(S_N);
{
  const w = 8.5, dt = 1 / S_HZ;
  let x = 0, v = 0;
  for (let i = 0; i < S_N; i++) {
    S_TAB[i] = x;
    const target = Math.max(-1, Math.min(1, travelAt(i / S_HZ) * 0.02));
    v += (w * w * (target - x) - 2 * w * v) * dt;
    x += v * dt;
  }
}
const steerAt = t => {
  const x = clamp01(t / ACTS26.结束) * (S_N - 1), i = Math.floor(x), f = x - i;
  return lerp(S_TAB[i], S_TAB[Math.min(S_N - 1, i + 1)], f);
};

function touchPosAt(t, L) {                // 触点位置；L = { C: 表冠中心, half: 滑动半程, p0: 进/出场点 }（均已按画幅缩放）
  const S = SCRIPT, C = L.C, half = L.half, p0 = L.p0;
  if (t < S.moveIn[0] || t > S.moveOut[1]) return { ...p0 };
  const tx = C.x, ty = C.y - half;
  if (t < S.moveIn[1]) {
    const f = easeIO((t - S.moveIn[0]) / (S.moveIn[1] - S.moveIn[0]));
    return { x: p0.x + (tx - p0.x) * f, y: p0.y + (ty - p0.y) * f };
  }
  if (t <= S.moveOut[0]) {
    for (const ev of EVENTS) {
      if (t >= ev.p[0] && t <= ev.u[1]) {
        const y = ev.y0 + (ev.y1 - ev.y0) * strokeProg(ev, t);
        return { x: C.x, y: C.y + y * (half / HALF) };
      }
    }
    // 两次触碰之间：手指抬离表冠，向右外侧挪一点，再落到下一次的起点
    let prev = null, next = null;
    for (const ev of EVENTS) { if (t < ev.p[0]) { next = ev; break; } prev = ev; }
    if (prev && next) {
      const f = easeIO((t - prev.u[1]) / (next.p[0] - prev.u[1]));
      const y = prev.y0 + (prev.y1 - prev.y0) * strokeProg(prev, t);
      const y2 = next.y0;
      const yy = (y + (y2 - y) * f) * (half / HALF);
      const lift = Math.sin(Math.PI * f) * 14 * (half / HALF);
      return { x: C.x + lift, y: C.y + yy };
    }
    return { x: C.x, y: C.y - half };
  }
  const f = easeIO((t - S.moveOut[0]) / (S.moveOut[1] - S.moveOut[0]));
  return { x: tx + (p0.x - tx) * f, y: ty + (p0.y - ty) * f };
}

const touchPressAt = t => EVENTS.reduce((m, ev) =>
  Math.max(m, smooth(t, ev.p[0], ev.p[1]) * (1 - smooth(t, ev.u[0], ev.u[1]))), 0);
const touchOpAt = t => smooth(t, SCRIPT.fadeIn[0], SCRIPT.fadeIn[1]) * (1 - smooth(t, SCRIPT.fadeOut[0], SCRIPT.fadeOut[1]));

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;

  // ── 表盘本体先画在一张 792×968（× RES）的离屏画布上；主画布不是表盘尺寸时只做等比摆放
  const FW = WATCH.w, FH = WATCH.h;
  const isFace = W === FW && H === FH;
  const isStage = W === STAGE_W && H === STAGE_H;
  const cover = !isStage && !isFace;

  // ── 样机几何：stage = 主体高 300/520 居中（对齐 38 卡片）；封面画幅 = 主体铺满画面宽度
  const frameImg = new Image();
  frameImg.src = watchFrameUrl;
  await frameImg.decode();
  const bodyW = FRAME.body.x1 - FRAME.body.x0, bodyH = FRAME.body.y1 - FRAME.body.y0;
  const stageK = isStage ? (H * FRAME.height) / bodyH
    : Math.min((W * COVER.width) / bodyW, (H * COVER.height) / bodyH);
  const imgX = W / 2 - ((FRAME.body.x0 + FRAME.body.x1) / 2) * stageK;
  const imgY = H / 2 - ((FRAME.body.y0 + FRAME.body.y1) / 2) * stageK;
  const hole = {
    x: imgX + FRAME.hole.x0 * stageK, y: imgY + FRAME.hole.y0 * stageK,
    w: (FRAME.hole.x1 - FRAME.hole.x0) * stageK, h: (FRAME.hole.y1 - FRAME.hole.y0) * stageK,
  };
  const crownCenter = isFace ? { x: 0, y: 0 } : {
    x: imgX + FRAME.crown.x * stageK, y: imgY + FRAME.crown.y * stageK,
  };
  const sh = stageK / ((STAGE_H * FRAME.height) / bodyH);   // 相对 stage 的放大倍率（触点/投影按它等比缩放）
  // 触点布局：进/出场点在表冠右下方（按 stage 的相对偏移缩放），并夹进画面安全区
  const p0 = {
    x: Math.max(40 * sh, Math.min(W - 46 * sh, crownCenter.x + (P0.x - 568.1) * sh)),
    y: Math.min(H - 46 * sh, crownCenter.y + (P0.y - 202.6) * sh),
  };
  const touchL = { C: crownCenter, half: HALF * sh, p0 };

  // 超采样：表盘画面在画布上被放大（封面画幅）时，表盘与 26 离屏都按 2× 渲染，字/点阵/刻度保持锐利
  const RES = hole.h / FH > 1.02 ? 2 : 1;

  // ── 26 的离屏画布：840×968（与 1080×1244 同比例，按表盘高度 1:1 渲染）× RES
  const OW = 840, OH = 968;
  const off = document.createElement('canvas');
  off.width = OW * RES; off.height = OH * RES;
  const S26 = createState26();
  const { tl: tl26 } = buildTimeline26(S26);
  const opts26 = { ...SCENE26_OPTS, steer: 0 };   // steer：表冠转向（弧度），每帧写入
  let main = null;                                 // 主鱼在 26 画面里的位置/航向（每帧由 onMain 写回）
  opts26.onMain = info => { main = info; };
  window.__MG_SCENE_OPTS = opts26;
  const sc26 = await createScene26(off, S26, {});
  delete window.__MG_SCENE_OPTS;
  const T = ACTS26.结束;

  const face = document.createElement('canvas');
  face.width = FW * RES; face.height = FH * RES;
  const fctx = face.getContext('2d');
  fctx.imageSmoothingEnabled = true; fctx.imageSmoothingQuality = 'high';

  // Apple Watch 样机：屏幕画面画进样机开孔，再盖上外壳（透明开孔 + 投影）
  function drawWatchFrame() {
    // 屏幕：先铺玻璃黑底，再画表盘画面
    ctx.save();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    // 表盘画面自带圆角黑底（圆角外透明），开孔矩形不再垫底色 —— 否则开孔矩形的角会露在表壳圆角外
    ctx.drawImage(face, hole.x, hole.y, hole.w, hole.h);
    ctx.restore();
    // 样机外壳（带投影，剪影来自 PNG 的 alpha）
    ctx.save();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.shadowColor = cover ? COVER.shadow : STAGE.shadow;
    ctx.shadowBlur = 34 * sh; ctx.shadowOffsetY = 16 * sh;
    ctx.drawImage(frameImg, imgX, imgY, FRAME.iw * stageK, FRAME.ih * stageK);
    ctx.restore();
  }

  // 封面画幅的底：深色底 + 表盘背后的冷色柔光（聚光到主体，四周压暗）
  function drawCoverBg() {
    ctx.fillStyle = COVER.bg; ctx.fillRect(0, 0, W, H);
    const cx = hole.x + hole.w / 2, cy = hole.y + hole.h / 2;
    const R0 = Math.max(hole.w, hole.h);
    const g = ctx.createRadialGradient(cx, cy, R0 * 0.30, cx, cy, R0 * 0.92);
    g.addColorStop(0, 'rgba(116,152,214,0.15)');
    g.addColorStop(0.55, 'rgba(72,92,128,0.07)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const v = ctx.createRadialGradient(cx, cy, R0 * 0.62, cx, cy, Math.max(W, H) * 0.78);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }

  // 触点（手指）：柔光 + 半透明接触圆点（按下收紧、变亮）；落指时带一圈回声
  function drawTouch(t) {
    const op = touchOpAt(t);
    if (op <= 0.002) return;
    const q = touchPosAt(t, touchL);
    const press = touchPressAt(t);
    const rad = (11 - 3 * press) * sh;
    ctx.save();
    ctx.globalAlpha = op;
    // 接触晕
    ctx.fillStyle = `rgba(255,255,255,${(0.09 + 0.05 * press).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(q.x, q.y, rad * 2.0, 0, TAU); ctx.fill();
    // 接触圆点
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 6 * sh; ctx.shadowOffsetY = 2 * sh;
    ctx.fillStyle = `rgba(255,255,255,${(0.26 + 0.16 * press).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(q.x, q.y, rad, 0, TAU); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = `rgba(255,255,255,${(0.58 + 0.24 * press).toFixed(3)})`;
    ctx.lineWidth = 1.4 * sh;
    ctx.beginPath(); ctx.arc(q.x, q.y, rad, 0, TAU); ctx.stroke();
    ctx.restore();
    // 落指回声环（每次触碰）
    for (const ev of EVENTS) {
      const d = t - ev.p[0];
      if (d > 0 && d < 0.5) {
        const u = d / 0.5;
        ctx.save();
        ctx.strokeStyle = `rgba(190,220,255,${(0.55 * (1 - u) * (1 - u)).toFixed(3)})`;
        ctx.lineWidth = 1.6 * sh;
        ctx.beginPath(); ctx.arc(q.x, q.y, (10 + 16 * u) * sh, 0, TAU); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }


  // ════════════════════════════════════════════════════════════════
  //  鳐鱼罗盘 HUD（画在表盘里、压在鱼头上）—— 盘面参照 Apple Watch Compass / Garmin HSI
  //    · 卡盘随航向转（航向朝上），屏幕正上方固定一枚 lubber 小三角
  //    · 刻度分级：5° 细刻度（转向时渐显）/ 10° 中刻度 / 30° 长刻度；90° 方位数字 000·090·180·270
  //    · 不画指针：空心菱形「基准标」停在未转向时的航向 yaw0；它到顶标的 accent 弧 = 转向角
  //    · 读数沿用 38 情绪遥测 HUD 的样式（白底 chip + X/Y 行 + 数值行 + halo 引线），按表盘 3.6× 放大
  // ════════════════════════════════════════════════════════════════
  const C_INK = 'rgba(234,242,252,0.95)', C_ACC = '#74ACFF';
  const C_PAPER = '#0a0f16';
  const HUD_INK = '#f2f2f2', HUD_PAPER = '#0d0d0d', HUD_ACC = '#74ACFF';   // 与 38 HUD 同款三色
  const MONO = '"IBM Plex Mono", ui-monospace, Menlo, monospace';
  const C_FADE = [1.35, 1.95, 12.55, 13.25];    // 淡入 / 淡出
  const compassOpAt = t => smooth(t, C_FADE[0], C_FADE[1]) * (1 - smooth(t, C_FADE[2], C_FADE[3]));
  const C_R = 128;        // 罗盘半径（表盘 px；舞台缩放后 ≈ 36px）

  // 38 风引线：深色描边 + 亮墨线（halo）
  function strokeHaloF(path, w, alpha, color = HUD_INK) {
    fctx.save();
    fctx.lineJoin = 'round'; fctx.lineCap = 'round';
    fctx.strokeStyle = 'rgba(7,7,7,0.9)'; fctx.lineWidth = w + 8; fctx.globalAlpha = alpha; fctx.stroke(path);
    fctx.strokeStyle = color; fctx.lineWidth = w; fctx.globalAlpha = alpha; fctx.stroke(path);
    fctx.restore();
  }

  function drawCompass(t) {
    if (!main) return;
    const op = compassOpAt(t);
    if (op <= 0.002) return;
    const cx = main.x / RES + (FW - OW) / 2, cy = main.y / RES;     // 26 离屏坐标（×RES）→ 表盘逻辑坐标（鱼头）
    const b = main.yaw, b0 = main.yaw0;                 // 当前航向 / 未转向基线（世界弧度）
    const steer = steerAt(t);
    const hot = Math.abs(steer) > 0.05;
    const hotK = clamp01(Math.abs(steer) / 0.55);
    const R = C_R;
    const f = fctx;

    f.save();
    f.globalAlpha = op;
    f.translate(cx, cy);
    f.lineCap = 'butt'; f.lineJoin = 'round';

    // ── 旋转卡盘（航向朝上） ──
    f.save();
    f.rotate(-b);

    // ── 驾驶舱式锥形明暗：只有转向扇区（基准 → 当前航向）蓝色高亮，其余沿圆周渐变淡出 ──
    const wrapPi = a => ((a + Math.PI * 3) % TAU) - Math.PI;
    const aH = b - Math.PI / 2, a0 = b0 - Math.PI / 2;         // 当前航向 / 基线（卡盘局部角）
    const prof = am => {
      const da = wrapPi(am - aH);                              // 相对当前航向（正 = 顺时针）
      const inside = steer > 0 ? (da <= 1e-6 && da >= -steer - 1e-6)
                   : steer < 0 ? (da >= -1e-6 && da <= -steer + 1e-6) : false;
      if (inside) return { k: 1, inside: true };
      const sameSide = steer !== 0 && Math.sign(da) === Math.sign(steer);
      const dist = Math.abs(da) - (sameSide ? Math.abs(steer) : 0);
      return { k: Math.exp(-Math.max(0, dist) / 0.5), inside: false };   // e 折 ≈ 29°
    };
    const C_TICK = 'rgba(166,200,255,0.96)';

    // 外环：逐段画（每 4° 一段的锥形渐变）——扇区内 accent，扇区外从亮到暗绕一圈
    {
      const N = 90, step = TAU / N;
      for (let i = 0; i < N; i++) {
        const am = i * step, pr = prof(am);
        const alpha = pr.inside ? 0.95 : 0.07 + 0.40 * pr.k;
        f.beginPath(); f.arc(0, 0, R, am, am + step + 0.003);
        f.strokeStyle = pr.inside ? C_ACC : C_TICK;
        f.globalAlpha = op * alpha; f.lineWidth = pr.inside ? 3.0 : 2.2; f.stroke();
      }
      f.globalAlpha = op;
    }

    // 扇区外发光
    if (Math.abs(steer) > 0.02) {
      f.beginPath(); f.arc(0, 0, R, a0, aH, steer < 0);
      f.strokeStyle = C_ACC; f.lineCap = 'round';
      f.globalAlpha = op * 0.20; f.lineWidth = 15; f.stroke();
      f.globalAlpha = op;
    }

    // 刻度：5° 细 / 10° 中 / 30° 长；亮度随所在角度渐变，扇区内蓝色高亮
    for (let d = 0; d < 360; d += 5) {
      const a = d * Math.PI / 180 - Math.PI / 2;
      const pr = prof(a);
      const len = d % 30 === 0 ? 22 : d % 10 === 0 ? 14 : 7;
      const tier = d % 30 === 0 ? 1 : d % 10 === 0 ? 0.78 : 0.5;
      let alpha, color;
      if (pr.inside) { alpha = 0.92 * (0.6 + 0.4 * tier); color = C_ACC; }
      else {
        alpha = (0.05 + 0.85 * pr.k) * tier;
        if (d % 10 !== 0) alpha *= (0.22 + 0.5 * hotK);      // 5° 细刻度转向时渐显
        color = C_TICK;
      }
      if (alpha < 0.015) continue;
      const c = Math.cos(a), s = Math.sin(a);
      f.globalAlpha = op * Math.min(1, alpha);
      f.strokeStyle = color; f.lineWidth = d % 30 === 0 ? 2.8 : d % 10 === 0 ? 2.4 : 2.0;
      f.beginPath();
      f.moveTo(c * (R - 1), s * (R - 1));
      f.lineTo(c * (R - 1 - len), s * (R - 1 - len));
      f.stroke();
    }
    f.globalAlpha = op;

    // 方位数字（字底朝盘心，随卡盘转；亮度同样渐变）
    f.font = `600 22px ${MONO}`;
    f.textAlign = 'center'; f.textBaseline = 'middle';
    for (const [bdeg, s] of [[0, '000'], [90, '090'], [180, '180'], [270, '270']]) {
      const a = bdeg * Math.PI / 180 - Math.PI / 2;
      const pr = prof(a);
      f.globalAlpha = op * (pr.inside ? 0.95 : 0.10 + 0.62 * pr.k);
      f.fillStyle = pr.inside ? C_ACC : 'rgba(214,228,246,0.96)';
      f.save(); f.rotate(bdeg * Math.PI / 180); f.fillText(s, 0, -(R - 52)); f.restore();
    }
    f.globalAlpha = op;

    // 转向弧核心：基准标 → 顶标（正好是转向角，accent）
    if (Math.abs(steer) > 0.02) {
      f.beginPath(); f.arc(0, 0, R, a0, aH, steer < 0);
      f.strokeStyle = C_ACC; f.lineWidth = 6.5; f.lineCap = 'round';
      f.globalAlpha = op * 0.95; f.stroke();
      f.lineCap = 'butt'; f.globalAlpha = op;
    }

    // 基准标（未转向时的航向）：环上的空心菱形
    {
      const c = Math.cos(a0), s = Math.sin(a0);
      const rr = 11, rw = 8;
      f.beginPath();
      f.moveTo(c * (R + rr), s * (R + rr));
      f.lineTo(c * R - s * rw, s * R + c * rw);
      f.lineTo(c * (R - rr), s * (R - rr));
      f.lineTo(c * R + s * rw, s * R - c * rw);
      f.closePath();
      f.fillStyle = C_PAPER; f.fill();
      f.lineWidth = 2.8; f.strokeStyle = C_INK; f.stroke();
    }

    f.restore();   // 结束旋转卡盘

    // ── 固定顶标（lubber）：环外小三角 + 伸进环内的细线 ──
    {
      f.beginPath();
      f.moveTo(0, -(R - 12)); f.lineTo(0, -(R + 4));
      f.strokeStyle = hot ? C_ACC : C_INK; f.lineWidth = 2.8; f.stroke();
      f.beginPath();
      f.moveTo(0, -(R + 2)); f.lineTo(-8, -(R + 20)); f.lineTo(8, -(R + 20)); f.closePath();
      f.fillStyle = hot ? C_ACC : C_INK; f.fill();
    }

    f.restore();   // 回到表盘坐标系（读数块用表盘绝对坐标）
    f.globalAlpha = 1;

    // ── 读数：只有 38 HUD 同款的白底 chip（TURN+50°）+ 引线，按表盘 3.6× 放大 ──
    {
      const K = 3.6;                                     // 38 的舞台字号 11.25px → 表盘 40.5px
      const deg = Math.round(steer * 180 / Math.PI);
      const l1 = `TURN${deg >= 0 ? '+' : '−'}${String(Math.abs(deg)).padStart(2, '0')}°`;

      const CH = 16.25 * K, SQ = 6.25 * K;
      const PADX = 5 * K, GAP = 5 * K, RIGHT = 5 * K;
      f.font = `500 ${11.25 * K}px ${MONO}`; const l1w = f.measureText(l1).width;
      const chipW = PADX + SQ + GAP + l1w + RIGHT;

      // 位置：默认在盘下方；放不下就放盘上方；水平居中并夹进安全区
      const M = 40;
      let ly = cy + R + 36, above = false;
      if (ly + CH > FH - M) { ly = cy - R - 36 - CH; above = true; }
      const lx = Math.max(M, Math.min(FW - M - chipW, cx - chipW / 2));

      // 引线：盘缘 → chip
      {
        const p = new Path2D();
        if (!above) { p.moveTo(cx, cy + R + 3); p.lineTo(lx + chipW / 2, ly - 2); }
        else { p.moveTo(cx, cy - R - 3); p.lineTo(lx + chipW / 2, ly + CH + 2); }
        strokeHaloF(p, 3.2, 0.55 * op);
      }

      f.save();
      f.globalAlpha = op;

      // 白底 chip
      f.fillStyle = HUD_INK; f.fillRect(lx, ly, chipW, CH);
      if (hot) { f.fillStyle = HUD_ACC; f.fillRect(lx + PADX, ly + PADX, SQ, SQ); }
      else { f.strokeStyle = HUD_PAPER; f.lineWidth = 3.6; f.strokeRect(lx + PADX + 1.8, ly + PADX + 1.8, SQ - 3.6, SQ - 3.6); }
      f.fillStyle = HUD_PAPER; f.font = `500 ${11.25 * K}px ${MONO}`; f.textBaseline = 'middle'; f.textAlign = 'left';
      f.fillText(l1, lx + PADX + SQ + GAP, ly + CH / 2 + 1);

      f.restore();
    }
  }

  function render(t) {
    const tt = Math.min(((t % T) + T) % T, T - 1e-4);

    // 脚本化触控：手指滑动量 → 鱼的转向（弹簧平滑后的 steer）
    opts26.steer = steerAt(tt);

    tl26.seek(tt, false);
    sc26.render(tt);

    // ── 表盘本体（792×968 × RES）：整块黑色填充裁成圆角，圆角外透明
    fctx.setTransform(RES, 0, 0, RES, 0, 0);
    fctx.globalAlpha = 1; fctx.globalCompositeOperation = 'source-over';
    fctx.clearRect(0, 0, FW, FH);
    fctx.save();
    rrect(fctx, 0, 0, FW, FH, WATCH.radius);
    fctx.clip();
    fctx.fillStyle = WATCH.bg; fctx.fillRect(0, 0, FW, FH);

    // 表盘屏幕：内缩一圈黑边，圆角裁切 + 26 的画面
    const bz = WATCH.bezel;
    fctx.save();
    rrect(fctx, bz, bz, FW - 2 * bz, FH - 2 * bz, WATCH.radius - bz);
    fctx.clip();
    // 26 是白底：invert 把亮暗翻成黑底，再 hue-rotate 180° 把蓝绿色相转回来（HUD 深灰 → 浅灰）
    fctx.filter = 'invert(1) hue-rotate(180deg)';
    fctx.imageSmoothingEnabled = true; fctx.imageSmoothingQuality = 'high';
    fctx.drawImage(off, (FW - OW) / 2, 0, OW, OH);
    fctx.filter = 'none';
    drawCompass(tt);   // 鳐鱼指针 HUD：画在表盘里、压在鱼头上
    fctx.restore();

    // 屏幕圆角轮廓：黑底上勾一圈极细的冷色沿，倒圆角形状才成立
    fctx.save();
    fctx.strokeStyle = 'rgba(170,200,245,0.30)';
    fctx.lineWidth = 1.6;
    rrect(fctx, bz, bz, FW - 2 * bz, FH - 2 * bz, WATCH.radius - bz);
    fctx.stroke();
    fctx.restore();
    fctx.restore();   // 结束最外层圆角裁切

    // ── 贴到主画布
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (isFace) {
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(face, 0, 0);
      return;
    }
    // 展示画幅：stage = 38 同款底色 #171717；封面画幅 = 聚光底（主体更大、背后冷色柔光、四周压暗）
    if (cover) drawCoverBg(); else { ctx.fillStyle = STAGE.bg; ctx.fillRect(0, 0, W, H); }
    drawWatchFrame();
    drawTouch(tt);   // 脚本化手指触点（stage / 封面画幅都画，按画幅等比缩放）
  }

  return { render };
}
