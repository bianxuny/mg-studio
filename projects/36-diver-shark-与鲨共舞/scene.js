// ════════════════════════════════════════════════════════════════
//  与鲨共舞 · 无限循环（一轮 16 秒）—— 极光光柱 · 点阵潜水员 × 双髻鲨绕柱共舞
//
//  沿用 32 深海巡游·鲨 的视觉体系（白底 · 等距网格 · 极光光柱 · 墨色 HUD），
//  去掉六芒星魔法阵；新加 🤿 点阵潜水员（diver.js），与双髻鲨绕光柱跳双人舞：
//    · 两者绕同一根竖轴盘旋上升（各 2 圈），相位差在 180° 附近呼吸 → 靠近—分开
//    · 一升一降镜像起伏；潜水员伸手 / 压坡 / 打腿，气泡从呼吸器一串串升起
//    · 鲨鱼摆尾、身体弯进弯里、压坡入弯，与潜水员错半拍呼应
//    · 首尾无缝：0 s 与 16 s 都是「空网格 + 光柱未起」，鱼在画面底外 / 顶外
// ════════════════════════════════════════════════════════════════
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, TAU, rgba, outCubic } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { createDiver, drawDiver, diverPlace, diverWorld, headLocalToBody, DIVER } from './diver.js';
import { createShark, drawShark, SHARK } from './shark.js';

export async function createScene(canvas, S) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originY: 0.70 });
  const k = u;

  const T = ACTS.结束;                  // 16 s
  const KICKS = 12;                     // 潜水员每轮打腿次数（整数 → 循环无缝）
  const BEATS = 8;                      // 双髻鲨每轮摆尾次数（整数，0.5 Hz 更从容）

  const diver = createDiver(DIVER);
  const shark = createShark(SHARK);

  const wrap = t => ((t % T) + T) % T;
  const BG = '#FFFFFF';
  const INK = '#33383E';                // 墨色（同 32 / 26 的 HUD）
  const [CX, CY] = iso(0, 0, 0);        // 光柱落点（地面原点）在屏幕上的位置

  // ── 干净冷色系（薄荷青 → 电光蓝 → 冷紫）
  const C_MINT = '#3DDBD9';
  const C_CYAN = '#33B1FF';
  const C_BLUE = '#4589FF';
  const C_VIOLET = '#8A3FFC';
  const C_LAV = '#BE95FF';

  // ── 时间轴
  const PIL_UP0 = 0.1, PIL_UP1 = 1.2;   // 光柱冲起
  const END_L0 = 13.4, END_L1 = 15.8;   // 谢幕：光柱 / 光点 / 气泡淡出
  const sstep = x => x * x * (3 - 2 * x);
  const pillarAt = tt => tt < PIL_UP0 ? 0
    : tt < PIL_UP1 ? outCubic((tt - PIL_UP0) / (PIL_UP1 - PIL_UP0)) : 1;
  const fadeAt = tt => 1 - sstep(clamp((tt - END_L0) / (END_L1 - END_L0)));

  // ── 极光光柱（同 32：细长冷色帘幕，摆动与亮度带都向上流动）
  const PIL_H = 900;
  const AURORA = [
    { x0: -28, sw: 12, cyc: 2, ph: 0.0, kY: 5.0, w: 20, col: C_MINT, a: 0.30, kB: 6.0, cb: 1, pb: 0.4 },
    { x0: -19, sw: 16, cyc: 3, ph: 1.7, kY: 5.8, w: 16, col: C_CYAN, a: 0.30, kB: 7.0, cb: 2, pb: 1.9 },
    { x0: -10, sw: 14, cyc: 2, ph: 0.6, kY: 4.4, w: 22, col: C_BLUE, a: 0.30, kB: 5.4, cb: 1, pb: 3.0 },
    { x0: -2, sw: 18, cyc: 3, ph: 3.1, kY: 6.2, w: 18, col: '#5B7CFF', a: 0.28, kB: 7.4, cb: 2, pb: 0.8 },
    { x0: 7, sw: 15, cyc: 2, ph: 2.2, kY: 4.8, w: 20, col: '#6F6BFF', a: 0.28, kB: 6.2, cb: 1, pb: 4.1 },
    { x0: 15, sw: 13, cyc: 3, ph: 4.4, kY: 5.4, w: 18, col: C_VIOLET, a: 0.28, kB: 6.8, cb: 2, pb: 2.6 },
    { x0: 24, sw: 11, cyc: 2, ph: 5.2, kY: 6.6, w: 16, col: '#82CFFF', a: 0.26, kB: 8.0, cb: 1, pb: 5.0 },
    { x0: 30, sw: 10, cyc: 3, ph: 1.1, kY: 5.6, w: 14, col: C_LAV, a: 0.26, kB: 7.0, cb: 2, pb: 3.6 },
  ];

  function ribbonPath(rb, tt, wMul) {
    const a = (tt / T) * TAU;
    const N = 26;
    const xs = new Float32Array(N + 1), ws = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) {
      const v = i / N;
      const sway = Math.sin(rb.kY * v - a * rb.cyc + rb.ph);
      xs[i] = CX + rb.x0 * (1 - 0.25 * v) + rb.sw * (0.25 + 0.75 * v) * sway;
      ws[i] = rb.w * (0.70 + 0.55 * v) * wMul;
    }
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const y = CY - (i / N) * PIL_H;
      i ? ctx.lineTo(xs[i] - ws[i] / 2, y) : ctx.moveTo(xs[i] - ws[i] / 2, y);
    }
    for (let i = N; i >= 0; i--) ctx.lineTo(xs[i] + ws[i] / 2, CY - (i / N) * PIL_H);
    ctx.closePath();
  }

  const PIL_ENV = v => v < 0.12 ? 1 - 0.15 * (v / 0.12)
    : v < 0.5 ? 0.85 - 0.30 * (v - 0.12) / 0.38
    : v < 0.82 ? 0.55 - 0.27 * (v - 0.5) / 0.32
    : 0.28 * (1 - (v - 0.82) / 0.18);

  function drawPillar(tt, hFrac, layer, fade = 1) {
    if (fade <= 0.002) return;
    const topY = CY - hFrac * PIL_H;
    const a = (tt / T) * TAU;

    ctx.save();
    ctx.beginPath(); ctx.rect(0, Math.max(0, topY), W, CY - Math.max(0, topY)); ctx.clip();
    ctx.globalCompositeOperation = 'source-over';

    const NS = 16;
    for (const rb of AURORA) {
      const g = ctx.createLinearGradient(0, CY, 0, CY - PIL_H);
      for (let j = 0; j <= NS; j++) {
        const v = j / NS;
        const flow = 0.60 + 0.40 * Math.sin(rb.kB * v - a * rb.cb + rb.pb);
        g.addColorStop(v, rgba(rb.col, rb.a * layer * PIL_ENV(v) * flow * fade));
      }
      ctx.fillStyle = g;
      for (const [wm, fm] of [[1.0, 0.5], [0.55, 0.75], [0.25, 1.0]]) {
        ribbonPath(rb, tt, wm);
        ctx.globalAlpha = fm;
        ctx.fill();
      }
    }

    // 白色光芯
    if (layer > 0.5) {
      ctx.globalAlpha = fade;
      const cg = ctx.createLinearGradient(0, CY, 0, CY - PIL_H);
      cg.addColorStop(0, 'rgba(255,255,255,0.92)');
      cg.addColorStop(0.45, 'rgba(255,255,255,0.55)');
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cg;
      const cw = 9;
      const xc = CX + 5 * Math.sin(a * 2 + 1.1);
      const xt = CX + 10 * Math.sin(a * 2 + 1.1 + 3.4);
      ctx.beginPath();
      ctx.moveTo(xc - cw / 2, CY); ctx.lineTo(xc + cw / 2, CY);
      ctx.lineTo(xt + cw * 0.3, CY - PIL_H); ctx.lineTo(xt - cw * 0.3, CY - PIL_H);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ── 上升光点（小方块，沿光柱往上飘；同 32）
  const rnd = rng(132);
  const SPARK_COL = [C_MINT, C_CYAN, C_BLUE, '#7C6BFF', C_LAV, '#82CFFF'];
  const sparks = Array.from({ length: 40 }, () => ({
    x: (rnd() - 0.5) * 120,
    ph: rnd(),
    cyc: 1 + Math.floor(rnd() * 2),
    s: 1.6 + rnd() * 3.0,
    col: SPARK_COL[Math.floor(rnd() * SPARK_COL.length)],
    a: 0.55 + rnd() * 0.45,
    sw: 6 + rnd() * 14,
  }));

  function drawSparks(tt, hFrac, fade = 1) {
    if (fade <= 0.002) return;
    const a = (tt / T) * TAU;
    const topY = CY - hFrac * PIL_H;
    ctx.save();
    for (const s of sparks) {
      const p = (s.ph + (tt / T) * s.cyc) % 1;
      const y = CY - p * PIL_H;
      if (y < topY || y > CY) continue;
      const x = CX + s.x + s.sw * Math.sin(a * s.cyc + s.ph * TAU);
      ctx.globalAlpha = clamp(s.a * Math.min(1, p * 8) * (1 - p) * 1.5) * fade;
      ctx.fillStyle = s.col;
      ctx.fillRect(x - s.s / 2, y - s.s / 2, s.s, s.s);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ── 潜水员：侧面朝向（屏幕横向），从左下缓缓上浮到右上，路径轻微左右摆动（偏转 ±20°）
  const DIV_PATH = { s0: -64, s1: 66, c0: 10, cAmp: 4, cw: 2, cph: 0.4, alt0: -86, alt1: 182, t0: 0.0, t1: 15.0 };
  function diverPose(t) {
    const tt = wrap(t);
    const a = (tt / T) * TAU;
    const uu = clamp((tt - DIV_PATH.t0) / (DIV_PATH.t1 - DIV_PATH.t0));
    const s = lerp(DIV_PATH.s0, DIV_PATH.s1, uu);                 // 屏幕横向（X−Z）
    const c = DIV_PATH.c0 + DIV_PATH.cAmp * Math.sin(a * DIV_PATH.cw + DIV_PATH.cph);   // 纵深（X+Z），略靠镜头一侧
    const X = (s + c) / 2, Z = (-s + c) / 2;
    // 航向 = 速度方向（纯侧向 = −π/4）+ 0.20 的抬头偏置；摆幅带来 ±20° 的轻微偏转
    const ds = (DIV_PATH.s1 - DIV_PATH.s0) / (DIV_PATH.t1 - DIV_PATH.t0);
    const dc = DIV_PATH.cAmp * DIV_PATH.cw * (TAU / T) * Math.cos(a * DIV_PATH.cw + DIV_PATH.cph);
    const yaw = Math.atan2((-ds + dc) * 0.5, (ds + dc) * 0.5) + 0.20;
    const turn = dc / ds;                                         // −0.36 … 0.36
    const alt = lerp(DIV_PATH.alt0, DIV_PATH.alt1, uu) + 5 * Math.sin(a * 2 + 0.6);
    const vz = (DIV_PATH.alt1 - DIV_PATH.alt0) / (DIV_PATH.t1 - DIV_PATH.t0);
    const climb = Math.atan2(vz, ds) * 0.30;                      // 顺着上浮方向轻抬头
    const kick = TAU * KICKS * (tt / T);
    return {
      x: X, z: Z, alt,
      yaw,
      pitch: climb + 0.04 * Math.sin(a * 2 + 1.4),
      roll: -0.30 - 0.10 * turn,                                  // 随偏转轻微压坡
      headPitch: 0.70 + 0.05 * Math.sin(a * 2 + 1.0),
      kick, kickAmp: 0.34 + 0.08 * Math.sin(a * 2 + 2.0), kneeAmp: 0.34, finAmp: 0.28,
      // 双臂像舞伴伸手：一臂前探、一臂侧展，交替起伏
      armL: {
        swing: 0.60 + 0.72 * Math.sin(a + 0.2), lift: 0.10 + 0.22 * Math.sin(a + 1.1),
        swing2: 0.45 + 0.62 * Math.sin(a - 0.1), lift2: 0.15 + 0.34 * Math.sin(a + 1.4),
      },
      armR: {
        swing: 0.45 - 0.55 * Math.sin(a + 0.5), lift: -0.12 - 0.20 * Math.sin(a + 1.4),
        swing2: 0.35 - 0.50 * Math.sin(a + 0.2), lift2: 0.05 - 0.30 * Math.sin(a + 1.7),
      },
      wave: a * 2,
    };
  }

  // ── 双髻鲨：绕光柱盘旋上升（2 圈，竖向起伏 ±65：先冲到上、再回落、再出顶），只在 7–8.5 s 与潜水员交错相会
  const SHK_ORB = { R: 29, Ramp: 2.5, alt0: -90, alt1: 184, th0: 2.2 + Math.PI, laps: 2, t0: 0.0, t1: 15.2 };
  const SHARK_BEND = 0.37;
  function sharkPose(t) {
    const tt = wrap(t);
    const a = (tt / T) * TAU;
    const uu = clamp((tt - SHK_ORB.t0) / (SHK_ORB.t1 - SHK_ORB.t0));
    const th = SHK_ORB.th0 + a * SHK_ORB.laps + 0.55 * Math.sin(a + 0.5);   // 靠近—分开（每圈一次）
    const alt = lerp(SHK_ORB.alt0, SHK_ORB.alt1, uu) + 65 * Math.sin(a + 0.2);  // 上冲—回落，绕柱画出一条竖向丝带，和潜水员错开高度
    const R = SHK_ORB.R * (1.06 - 0.12 * uu) - SHK_ORB.Ramp * Math.sin(a + 0.2);
    const Rf = R / SHARK_BEND;
    const r0x = Math.cos(th), r0z = Math.sin(th), t0x = -r0z, t0z = r0x;
    const lead = 0.34 + 0.07 * Math.sin(th + 0.5);
    const bank = 0.24 + 0.05 * Math.sin(th + 1.1);
    const vh = SHK_ORB.R * SHK_ORB.laps * TAU / T;
    const vz = (SHK_ORB.alt1 - SHK_ORB.alt0) / (SHK_ORB.t1 - SHK_ORB.t0);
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
      const X = R * r0x + pr * r0x + pt * t0x;
      const Z = R * r0z + pr * r0z + pt * t0z;
      return iso(X, alt + hb, Z);
    };
    const [sx, sy] = iso(R * r0x, alt, R * r0z);
    const depth = R * (Math.cos(th) + Math.sin(th));
    return { phase: TAU * BEATS * (tt / T), place, sx, sy, depth };
  }

  // ── 气泡：从潜水员呼吸器冒出，一串串往上飘（每串整轮整数次 → 循环无缝）
  const brnd = rng(136);
  const BUB_COL = ['#82CFFF', C_CYAN, C_MINT, '#A6C8FF'];
  const bubbles = Array.from({ length: 36 }, () => ({
    ph: brnd(),
    cyc: 8 + Math.floor(brnd() * 5),
    s: 1.8 + brnd() * 2.6,
    col: BUB_COL[Math.floor(brnd() * BUB_COL.length)],
    sw: 2 + brnd() * 4,
    swp: brnd() * TAU,
    rise: 16 + brnd() * 14,
  }));
  const REG = { ax: (0.5 - 0.088) * DIVER.TL, z: 0, h: -0.054 * DIVER.TL };   // 呼吸器（头局部）

  function drawBubbles(tt, fade = 1) {
    if (fade <= 0.002) return;
    ctx.save();
    for (const b of bubbles) {
      const p = ((tt / T) * b.cyc + b.ph) % 1;
      const tb = wrap(tt - p * (T / b.cyc));
      const dp = diverPose(tb);
      const [ax, z, h] = headLocalToBody(dp, REG.ax, REG.z, REG.h, DIVER.TL);
      const [wx, wy, wz] = diverWorld(dp)(ax, z, h);
      const y = wy + b.rise * (p + 0.25 * p * p);
      const dr = b.sw * p;
      const [sx, sy] = iso(wx + dr * Math.sin(b.swp + p * 5), y, wz + dr * Math.cos(b.swp + p * 5));
      if (sy < -40 || sy > H + 40 || sx < -40 || sx > W + 40) continue;
      const s = b.s * (0.55 + 0.45 * p);
      ctx.globalAlpha = clamp((1 - p) * 0.95 * Math.min(1, p * 10)) * fade;
      ctx.fillStyle = b.col;
      ctx.fillRect(sx - s / 2, sy - s / 2, s, s);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ── HUD 读数（同 32 的标注风格）：追踪角框 + 型号 + X / Y 坐标 + 底部追踪状态
  const MONO = (px, w = 500) => `${w} ${px}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
  function drawHud(tt, dp, sp) {
    const fs = Math.max(10, 1.75 * u);
    ctx.save();
    ctx.fillStyle = INK; ctx.strokeStyle = INK;
    ctx.font = MONO(fs); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.lineWidth = Math.max(0.5, 0.13 * u);

    const tag = (sx, sy, id) => {
      if (sy < -60 || sy > H + 60 || sx < -60 || sx > W + 60) return;
      const g = 8.5 * u, arm = 3 * u;
      ctx.globalAlpha = 0.72;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const px = sx + dx * g, py = sy + dy * g;
        ctx.beginPath(); ctx.moveTo(px - dx * arm, py); ctx.lineTo(px, py); ctx.lineTo(px, py - dy * arm); ctx.stroke();
      }
      ctx.globalAlpha = 0.88;
      ctx.fillText(id, sx + 20 * u, sy - 26 * u);
      ctx.fillText(`X ${Math.round(sx * 10)}  Y ${Math.round(sy * 10)}`, sx + 20 * u, sy - 26 * u + fs * 1.5);
    };

    const [dsx, dsy] = iso(dp.x, dp.alt, dp.z);
    tag(dsx, dsy, 'DIV-36');
    tag(sp.sx, sp.sy, 'SHK-36');

    ctx.globalAlpha = 0.72;
    ctx.fillText('TRACKING 02', 34 * u, H - 40 * u);
    ctx.fillText(`λ ${SHARK.waves.toFixed(2)}L   f ${(BEATS / T).toFixed(2)}Hz`, 34 * u, H - 40 * u + fs * 1.6);

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    const tt = wrap(t);
    const pil = pillarAt(tt);
    const fade = fadeAt(tt);

    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);

    // 等距网格（静止）
    drawIsoGrid(ctx, iso, u, { extent: 82, step: 7, alpha: 0.8 });

    const dp = diverPose(tt);
    dp.place = diverPlace(iso, dp);
    const sp = sharkPose(tt);
    const diverFar = (dp.x + dp.z) < 0;       // 绕到光柱远侧（X+Z < 0）的在光柱后面
    const sharkFar = sp.depth < 0;

    // 远侧（光柱后）先画
    if (diverFar) drawDiver(ctx, diver, dp, k);
    if (sharkFar) drawShark(ctx, shark, sp, k);

    // 极光光柱（整根一次画完）
    if (pil > 0.002) drawPillar(tt, pil, 0.85, fade);

    // 近侧（光柱前）后画
    if (!diverFar) drawDiver(ctx, diver, dp, k);
    if (!sharkFar) drawShark(ctx, shark, sp, k);

    // 上升光点 + 气泡 + HUD
    if (pil > 0.002) drawSparks(tt, pil, fade);
    drawBubbles(tt, fade);
    drawHud(tt, dp, sp);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  }

  return { render };
}
