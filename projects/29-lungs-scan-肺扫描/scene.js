// ════════════════════════════════════════════════════════════════
//  肺扫描 · 画面层（一轮 12 秒）—— CT 扫描卡：科研 + HUD
//
//  卡片结构（对照参考 illos.dev · Lungs scan card）：
//    · 上半 viewer：四角取景框、左上 CT 参数、右上扫描参数、左侧刻度、左下 5 CM 比例尺；
//      中央是冠状位半调点阵粉肺（深色轮廓点 + 玫瑰粉点 + 青绿点片 + 支气管点链）
//      + 9 个 landmark 小方框与引线（扫描线经过时依次亮起）
//    · 下半 panel：标题 Lungs + 说明 + Scan 按钮 + 折叠按钮；VOLUME 读数 + 体积曲线；
//      底栏 BREATH / LANDMARKS / SCAN（20 格进度 + 状态 Read）
//
//  时序：静 0 → 显影 0.5 → 呼吸 2.2 → 扫描 4.4 → 示踪 8.2 → 收敛 10.0 → 11.? 结束
//  所有随时间变化的量都只依赖 t 与 S（确定性）
// ════════════════════════════════════════════════════════════════
import { ACTS } from './timeline.js';
import { clamp, lerp, ss, outCubic, backOut, TAU, rgba } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { createLungs, TONES, CONFIG } from './lungs.js';

export { CONFIG };

// ── 配色
const INK = '#33383E';
const TITLE = '#1F2429';
const MUTED = '#737A82';
const LIGHT = '#B4B9BF';
const BORDER = '#D8DBDF';
const BG = '#F4F5F7';
const TEAL = '#17877B';
const TEAL_DARK = '#0E5F56';

const MONO = (px, w = 500) => `${w} ${px}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
const SANS = (px, w = 400) => `${w} ${px}px "IBM Plex Sans", system-ui, -apple-system, sans-serif`;
const sm = x => ss(clamp(x));

const hexMix = (a, b, k) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  return `rgb(${Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, k))},${Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, k))},${Math.round(lerp(pa & 255, pb & 255, k))})`;
};

// ── 版式（设计单位 u，画布 165 × 190 u）
const CARD = { x0: 8, x1: 157, y0: 8, y1: 184, r: 1.8 };
const VIEW = { x0: 8, x1: 157, y0: 8, y1: 122.5 };
const BRK = { x0: 12.5, x1: 152.5, y0: 12.5, y1: 118 };
const CY_U = 70;
const TRACE = { x0: 16, x1: 149, top: 148.5, base: 161.5, vmax: 0.8 };
const T_BREATH = 2.2, PERIOD = 2.4, IN_FRAC = 0.38;
const T_TRACER_ARRIVE = 9.66;
const SCAN_DIM_AT = 4.02;

// ── 呼吸：吸 0.38 周期（快）→ 呼 0.62 周期（慢），10.3s 峰值后收平
function breathAt(t) {
  if (t <= T_BREATH) return 0;
  const p = ((t - T_BREATH) % PERIOD) / PERIOD;
  const b = p < IN_FRAC
    ? 0.5 - 0.5 * Math.cos(Math.PI * p / IN_FRAC)
    : 0.5 + 0.5 * Math.cos(Math.PI * (p - IN_FRAC) / (1 - IN_FRAC));
  return b * sm((t - T_BREATH) / 0.35) * (1 - sm((t - 10.3) / 1.45));
}
const bumpAt = t => Math.exp(-(((t - T_TRACER_ARRIVE) / 0.24) ** 2));
function volAt(t) {
  const n = sm((t - T_BREATH) / 0.6) * (0.004 * Math.sin(t * 17) + 0.003 * Math.sin(t * 29 + 1));
  return 0.08 + 0.42 * breathAt(t) + 0.22 * bumpAt(t) + n;
}

export async function createScene(canvas, S) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const u = H / 190;
  const { iso } = createIso(W, H, { originY: 0.60 });
  const lungs = createLungs(CONFIG);
  const SCL = lungs.scale;
  const CX = W / 2, CY = CY_U * u;

  let cur = { b: 0, t: 0 };
  const toPx = (x, y) => [CX + x * SCL * u, CY + y * SCL * u];

  // 肺点随呼吸：绕各自肺门扩张
  function lungDot(sideIdx, x, y) {
    const [hx, hy] = lungs.sides[sideIdx].hilum;
    return toPx(hx + (x - hx) * (1 + 0.046 * cur.b), hy + (y - hy) * (1 + 0.030 * cur.b));
  }

  // ── 基础绘制工具（坐标以 u 为单位）
  function text(s, x, y, size, o = {}) {
    const a = o.alpha ?? 1;
    if (a <= 0.003) return;
    ctx.save();
    ctx.globalAlpha = clamp(a);
    ctx.fillStyle = o.color || INK;
    ctx.font = o.mono ? MONO(size * u, o.weight ?? 500) : SANS(size * u, o.weight ?? 400);
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = o.base || 'alphabetic';
    ctx.fillText(s, x * u, y * u);
    ctx.restore();
  }
  function line(x0, y0, x1, y1, alpha, lw = 0.2, color = INK) {
    if (alpha <= 0.003) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(0.5, lw * u);
    ctx.beginPath(); ctx.moveTo(x0 * u, y0 * u); ctx.lineTo(x1 * u, y1 * u); ctx.stroke();
    ctx.restore();
  }
  function rrect(x0, y0, x1, y1, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x0 * u, y0 * u, (x1 - x0) * u, (y1 - y0) * u, r * u);
    else ctx.rect(x0 * u, y0 * u, (x1 - x0) * u, (y1 - y0) * u);
  }

  // ── 卡片外框 + viewer 的取景框 / 参数 / 刻度 / 比例尺
  function drawCard(t) {
    const ca = sm(t / 0.35);
    ctx.save();
    ctx.globalAlpha = ca;
    ctx.fillStyle = P.white;
    rrect(CARD.x0, CARD.y0, CARD.x1, CARD.y1, CARD.r); ctx.fill();
    ctx.globalAlpha = ca; ctx.strokeStyle = BORDER; ctx.lineWidth = Math.max(0.6, 0.2 * u);
    rrect(CARD.x0, CARD.y0, CARD.x1, CARD.y1, CARD.r); ctx.stroke();
    // 上下分区线
    line(VIEW.x0, VIEW.y1, VIEW.x1, VIEW.y1, 0.85 * ca, 0.2, BORDER);
    ctx.restore();

    // 四角取景框
    const e = outCubic(clamp(t / 0.45));
    if (e > 0) {
      const arm = 3.4 * e;
      ctx.save();
      ctx.strokeStyle = '#9AA1A8'; ctx.lineWidth = Math.max(0.6, 0.22 * u); ctx.globalAlpha = 0.9;
      for (const [cx, cy, dx, dy] of [[BRK.x0, BRK.y0, 1, 1], [BRK.x1, BRK.y0, -1, 1], [BRK.x0, BRK.y1, 1, -1], [BRK.x1, BRK.y1, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo((cx + dx * arm) * u, cy * u); ctx.lineTo(cx * u, cy * u); ctx.lineTo(cx * u, (cy + dy * arm) * u);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 顶部 CT 参数
    const hd = sm((t - 0.1) / 0.35);
    if (hd > 0) {
      ['CT  CORONAL', 'LUNG WINDOW', 'THK 1.5 MM'].forEach((s, i) =>
        text(s, BRK.x0 + 4, BRK.y0 + 6.0 + i * 1.95, 1.28, { mono: true, color: MUTED, alpha: 0.95 * hd }));
      ['W 1500   L -600', 'KV 120   MA 180', 'FOV 36 CM'].forEach((s, i) =>
        text(s, BRK.x1 - 4, BRK.y0 + 6.0 + i * 1.95, 1.28, { mono: true, color: MUTED, alpha: 0.95 * hd, align: 'right' }));
    }

    // 左侧刻度：自上而下逐个落下
    for (let i = 0; i < 40; i++) {
      const k = sm((t - 0.06 - i * 0.006) / 0.12);
      if (k <= 0) continue;
      const y = 27 + i * 1.95;
      line(17.0, y, 17.0 + (i % 5 === 0 ? 2.0 : 1.0) * k, y, 0.9 * k, 0.16, LIGHT);
    }

    // 左下比例尺
    const sb = sm((t - 0.22) / 0.3);
    if (sb > 0) {
      line(17.0, 112.5, 17.0 + 12.5 * sb, 112.5, 0.85 * sb, 0.2, MUTED);
      line(17.0, 111.4, 17.0, 113.6, 0.85 * sb, 0.2, MUTED);
      line(17.0 + 12.5 * sb, 111.4, 17.0 + 12.5 * sb, 113.6, 0.85 * sb, 0.2, MUTED);
      text('5 CM', 17.0, 110.4, 1.12, { mono: true, color: MUTED, alpha: 0.9 * sb });
    }
  }

  // ── viewer 内极淡的等距网格（系列签名，压得很轻不抢主体）
  function drawGrid(t) {
    const a = sm(t / 0.5);
    if (a <= 0) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(VIEW.x0 * u, VIEW.y0 * u, (VIEW.x1 - VIEW.x0) * u, (VIEW.y1 - VIEW.y0) * u); ctx.clip();
    drawIsoGrid(ctx, iso, u, { extent: 82, step: 7, alpha: 0.5 * a });
    ctx.restore();
  }

  // ── 半调点阵：气管 / 主支气管 + 两肺
  function drawLungs(c, t, mul = 1) {
    const b = cur.b;
    // 气管 + 主支气管（静态）
    for (const d of lungs.air) {
      const k = outCubic(clamp((t - (0.5 + (1 - d.order) * 0.55)) / 0.4));
      if (k <= 0) continue;
      const [px, py] = toPx(d.x, d.y);
      c.globalAlpha = clamp(d.a * k * mul);
      c.fillStyle = TONES[d.tone];
      const rr = d.r * (0.5 + 0.5 * backOut(k)) * SCL * u;
      c.beginPath(); c.arc(px, py, rr, 0, TAU); c.fill();
    }
    // 两肺
    for (let si = 0; si < lungs.sides.length; si++) {
      for (const d of lungs.sides[si].dots) {
        const start = 0.5 + d.order * 1.02 + d.jit * 0.12;
        const k = outCubic(clamp((t - start) / 0.45));
        if (k <= 0) continue;
        const pop = backOut(k);
        const [px, py] = lungDot(si, d.x, d.y);
        const tw = d.kind === 0 ? 1 : (0.86 + 0.14 * Math.sin(t * d.sp * 1.8 + d.ph));
        c.globalAlpha = clamp(d.a * k * tw * mul);
        c.fillStyle = TONES[d.tone];
        const rr = d.r * (0.45 + 0.55 * pop) * (1 + 0.10 * b) * SCL * u;
        c.beginPath(); c.arc(px, py, rr, 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;
  }

  // ── 扫描线
  function drawScan(t, scanY) {
    if (t < ACTS.扫描) return;
    const a = sm((t - ACTS.扫描) / 0.12) * (1 - sm((t - ACTS.扫描 - 3.8) / 0.45));
    if (a <= 0.003) return;
    const y = CY + scanY * SCL * u, x0 = 42 * u, x1 = 123 * u;
    ctx.save();
    const g = ctx.createLinearGradient(0, y - 4.6 * u, 0, y);
    g.addColorStop(0, rgba(TEAL, 0)); g.addColorStop(1, rgba(TEAL, 0.15 * a));
    ctx.fillStyle = g; ctx.globalAlpha = 1;
    ctx.fillRect(x0, y - 4.6 * u, x1 - x0, 4.6 * u);
    ctx.strokeStyle = TEAL; ctx.globalAlpha = 0.95 * a;
    ctx.lineWidth = Math.max(0.8, 0.42 * u);
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    ctx.lineWidth = Math.max(0.6, 0.3 * u);
    ctx.beginPath();
    ctx.moveTo(x0, y - 1.3 * u); ctx.lineTo(x0, y + 1.3 * u);
    ctx.moveTo(x1, y - 1.3 * u); ctx.lineTo(x1, y + 1.3 * u);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ── 9 个 landmark 小方框 + 引线（扫描线经过时依次亮起）
  function drawLandmarks(t, scanY) {
    for (const lm of lungs.landmarks) {
      const lit = sm((scanY - lm.t[1]) / 2.2);
      if (lit <= 0.01) continue;
      const blink = lm.id === '8' ? Math.exp(-(((t - T_TRACER_ARRIVE - 0.08) / 0.34) ** 2)) : 0;
      const col = blink > 0.02 ? hexMix('#8E959C', TEAL, blink) : '#8E959C';
      // 目标点（在肺上的点随呼吸动）
      const [tx, ty] = lm.side < 0 ? toPx(lm.t[0], lm.t[1]) : lungDot(lm.side, lm.t[0], lm.t[1]);
      const [bx, by] = toPx(lm.b[0], lm.b[1]);
      const h = 2.5 * (1 + 0.16 * blink);

      const bcol = blink > 0.02 ? hexMix('#6E767E', TEAL, blink) : '#6E767E';
      ctx.save();
      // 白底盖住下面点阵
      ctx.globalAlpha = 0.92 * lit; ctx.fillStyle = P.white;
      ctx.fillRect(bx - (h + 0.25) * u, by - (h + 0.25) * u, (2 * h + 0.5) * u, (2 * h + 0.5) * u);
      // 细方框（bx, by 已是像素坐标）
      ctx.globalAlpha = 0.95 * lit; ctx.strokeStyle = bcol;
      ctx.lineWidth = Math.max(0.7, 0.26 * u);
      ctx.strokeRect(bx - h * u, by - h * u, 2 * h * u, 2 * h * u);

      // 引线：从方框边缘指向目标点
      const vx = lm.t[0] - lm.b[0], vy = lm.t[1] - lm.b[1];
      const sx_ = Math.min(Math.abs(vx) > 1e-3 ? h / Math.abs(vx) : 1e9, Math.abs(vy) > 1e-3 ? h / Math.abs(vy) : 1e9);
      const [ex, ey] = toPx(lm.b[0] + vx * Math.min(1, sx_), lm.b[1] + vy * Math.min(1, sx_));
      ctx.globalAlpha = 0.72 * lit; ctx.strokeStyle = bcol;
      ctx.lineWidth = Math.max(0.6, 0.2 * u);
      ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(tx, ty); ctx.stroke();
      // 目标点
      ctx.globalAlpha = 0.9 * lit; ctx.fillStyle = bcol;
      ctx.beginPath(); ctx.arc(tx, ty, (0.36 + 0.16 * blink) * u, 0, TAU); ctx.fill();
      ctx.restore();

      // 编号（屏幕坐标 u，而不是局部坐标）
      const boxU = bx / u, boxV = by / u;
      const lx = lm.lab === 'left' ? boxU - h - 1.2 : boxU + h + 1.2;
      text(lm.id, lx, boxV + 0.45, 1.25, { mono: true, weight: 600, color: bcol, alpha: 0.95 * lit, align: lm.lab === 'left' ? 'right' : 'left' });
    }
  }

  // ── 示踪：青绿粒子团沿气道前进
  function drawTracer(t) {
    if (t < ACTS.示踪) return;
    const s = S.tracer;
    const tailA = 1 - sm((t - 9.85) / 0.75);
    const headA = 1 - sm((t - 9.95) / 0.55);
    const head = lungs.tracerAt(s);
    const hp = toPx(head[0], head[1]);
    ctx.save();
    ctx.fillStyle = TEAL; ctx.strokeStyle = TEAL;
    for (let i = 1; i <= 30; i++) {
      const s2 = s - i * 0.007;
      if (s2 <= 0) break;
      const p = lungs.tracerAt(s2), [px, py] = toPx(p[0], p[1]);
      const k = 1 - i / 31;
      const jit = Math.sin(i * 2.3 + t * 6) * 0.8 * (1 - k * 0.5);
      ctx.globalAlpha = 0.62 * Math.pow(k, 1.5) * tailA;
      ctx.beginPath();
      ctx.arc(px + jit * u, py + Math.cos(i * 1.7 + t * 5) * 0.55 * u, (0.36 * k + 0.14) * SCL * u, 0, TAU);
      ctx.fill();
    }
    if (headA > 0.01) {
      const pulse = 1 + 0.12 * Math.sin(t * 19);
      ctx.globalAlpha = 0.13 * headA;
      ctx.beginPath(); ctx.arc(hp[0], hp[1], 3.6 * u * pulse, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.4 * headA;
      ctx.lineWidth = Math.max(0.6, 0.26 * u);
      ctx.beginPath(); ctx.arc(hp[0], hp[1], 2.0 * u * pulse, 0, TAU); ctx.stroke();
      for (let i = 0; i < 5; i++) {
        const ang = t * 2.6 + i * TAU / 5;
        const rad = (0.55 + 0.4 * Math.sin(t * 3 + i * 1.3)) * u;
        ctx.globalAlpha = (0.65 + 0.3 * Math.sin(t * 5 + i)) * headA;
        ctx.beginPath(); ctx.arc(hp[0] + Math.cos(ang) * rad * 1.6, hp[1] + Math.sin(ang) * rad * 1.6, 0.34 * u, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 0.94 * headA;
      ctx.beginPath(); ctx.arc(hp[0], hp[1], 0.85 * u, 0, TAU); ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // 示踪到达：目标处散开一圈青环
  function drawArrival(t) {
    if (t < T_TRACER_ARRIVE - 0.05) return;
    const k = sm((t - T_TRACER_ARRIVE + 0.05) / 0.9);
    if (k >= 1) return;
    const [ex, ey] = lungDot(1, lungs.tracerEnd[0], lungs.tracerEnd[1]);
    ctx.save();
    ctx.strokeStyle = TEAL;
    ctx.globalAlpha = 0.5 * (1 - k);
    ctx.lineWidth = Math.max(0.6, 0.26 * u);
    ctx.beginPath(); ctx.arc(ex, ey, (1.4 + 7.0 * outCubic(k)) * u, 0, TAU); ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ── 下半 panel：标题 / 按钮 / VOLUME 曲线 / BREATH · LANDMARKS · SCAN
  function drawPanel(t, scanY) {
    const pan = sm((t - 0.15) / 0.45);
    if (pan <= 0.003) return;

    // 标题与说明
    text('Lungs', 16, 133.9, 4.0, { weight: 600, color: TITLE, alpha: 0.96 * pan });
    text('Tap an airway to send a puff of tracer.', 16, 139.2, 1.62, { color: MUTED, alpha: 0.95 * pan });

    // Scan 按钮（4.3s 附近按一下）
    const press = Math.exp(-(((t - 4.3) / 0.26) ** 2));
    const bx0 = 119, bx1 = 143, by0 = 127.2, by1 = 135.8;
    const bcx = (bx0 + bx1) / 2, bcy = (by0 + by1) / 2, bs = 1 - 0.035 * press;
    ctx.save();
    ctx.globalAlpha = pan;
    ctx.translate(bcx * u, bcy * u); ctx.scale(bs, bs); ctx.translate(-bcx * u, -bcy * u);
    ctx.fillStyle = hexMix(TEAL, TEAL_DARK, press * 0.8);
    rrect(bx0, by0, bx1, by1, 1.0); ctx.fill();
    // 图标：取景框四角 + 中线
    ctx.strokeStyle = P.white; ctx.lineWidth = Math.max(0.6, 0.26 * u);
    const ix = 125.6, iy = bcy, ia = 1.75, iarm = 0.85;
    ctx.globalAlpha = pan * 0.95;
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const px = (ix + dx * ia) * u, py = (iy + dy * ia) * u;
      ctx.beginPath(); ctx.moveTo(px - dx * iarm * u, py); ctx.lineTo(px, py); ctx.lineTo(px, py - dy * iarm * u); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo((ix - 0.75) * u, iy * u); ctx.lineTo((ix + 0.75) * u, iy * u); ctx.stroke();
    ctx.restore();
    text('Scan', 129.6, 132.35, 1.95, { weight: 500, color: P.white, alpha: 0.98 * pan });

    // 折叠按钮
    ctx.save();
    ctx.globalAlpha = pan;
    ctx.fillStyle = P.white; rrect(144.6, by0, 152.2, by1, 1.0); ctx.fill();
    ctx.strokeStyle = BORDER; ctx.lineWidth = Math.max(0.6, 0.18 * u); rrect(144.6, by0, 152.2, by1, 1.0); ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = Math.max(0.6, 0.26 * u); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // 两个对指的折角（收拢）
    ctx.beginPath();
    ctx.moveTo(146.6 * u, 130.0 * u); ctx.lineTo(148.1 * u, 131.5 * u); ctx.lineTo(146.6 * u, 133.0 * u);
    ctx.moveTo(150.2 * u, 130.0 * u); ctx.lineTo(148.7 * u, 131.5 * u); ctx.lineTo(150.2 * u, 133.0 * u);
    ctx.stroke();
    ctx.restore();

    // VOLUME 行
    text('VOLUME', 16, 145.9, 1.22, { mono: true, color: MUTED, alpha: 0.95 * pan });
    text(`${volAt(t).toFixed(2)} L`, 149, 145.9, 1.3, { mono: true, weight: 600, color: INK, alpha: 0.95 * pan, align: 'right' });

    // 体积曲线
    line(TRACE.x0, TRACE.base, TRACE.x1, TRACE.base, 0.5 * pan, 0.16, BORDER);
    const tNow = Math.min(t, ACTS.结束);
    const X = tau => TRACE.x0 + (tau / ACTS.结束) * (TRACE.x1 - TRACE.x0);
    const Y = v => TRACE.base - clamp(v / TRACE.vmax) * (TRACE.base - TRACE.top);
    const pts = [];
    for (let tau = 0; tau < tNow; tau += 0.04) pts.push([X(tau), Y(volAt(tau))]);
    pts.push([X(tNow), Y(volAt(tNow))]);
    ctx.save();
    ctx.globalAlpha = 0.06 * pan; ctx.fillStyle = TEAL;
    ctx.beginPath();
    ctx.moveTo(pts[0][0] * u, TRACE.base * u);
    for (const [x, y] of pts) ctx.lineTo(x * u, y * u);
    ctx.lineTo(pts[pts.length - 1][0] * u, TRACE.base * u);
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.95 * pan;
    ctx.strokeStyle = TEAL; ctx.lineWidth = Math.max(0.8, 0.36 * u);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * u, y * u) : ctx.moveTo(x * u, y * u)));
    ctx.stroke();
    const [ex, ey] = pts[pts.length - 1];
    ctx.globalAlpha = 0.35 * pan; ctx.lineWidth = Math.max(0.6, 0.22 * u);
    ctx.beginPath(); ctx.arc(ex * u, ey * u, 1.15 * u, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 0.95 * pan; ctx.fillStyle = TEAL;
    ctx.beginPath(); ctx.arc(ex * u, ey * u, 0.52 * u, 0, TAU); ctx.fill();
    ctx.restore();

    // 底栏分隔线
    line(54, 167.5, 54, 181.5, 0.55 * pan, 0.18, BORDER);
    line(91.5, 167.5, 91.5, 181.5, 0.55 * pan, 0.18, BORDER);

    const lb = 172.4, vb = 179.0;
    text('BREATH', 16, lb, 1.18, { mono: true, color: MUTED, alpha: 0.95 * pan });
    text('LANDMARKS', 57.5, lb, 1.18, { mono: true, color: MUTED, alpha: 0.95 * pan });
    text('SCAN', 95, lb, 1.18, { mono: true, color: MUTED, alpha: 0.95 * pan });

    // 呼吸状态
    let br = 'Hold';
    if (t > T_BREATH + 0.05) br = (breathAt(t + 0.03) - breathAt(t - 0.03)) > 0.0004 ? 'Inhale' : 'Exhale';
    if (t < 2.6) br = 'Hold';
    text(br, 16, vb, 2.9, { weight: 500, color: TITLE, alpha: 0.96 * pan });

    // landmark 计数
    let n = 0;
    for (const lm of lungs.landmarks) if (scanY >= lm.t[1]) n++;
    text(`${String(n).padStart(2, '0')}/09`, 57.5, vb - 0.25, 2.45, { mono: true, weight: 500, color: INK, alpha: 0.95 * pan });

    // 进度格 + 状态
    const cells = 20, cw = 1.55, gap = 0.33, cy = 175.6, ch = 1.55;
    const filled = Math.floor(S.scan * cells + 1e-6);
    for (let i = 0; i < cells; i++) {
      ctx.globalAlpha = pan;
      ctx.fillStyle = i < filled ? TEAL : rgba(INK, 0.10);
      ctx.fillRect((95 + i * (cw + gap)) * u, cy * u, cw * u, ch * u);
    }
    ctx.globalAlpha = 1;
    let st = '—', stc = MUTED, stw = 500;
    if (t >= ACTS.扫描) { st = 'Scan'; stc = INK; }
    if (t >= ACTS.扫描 + 3.8) { st = 'Read'; stc = TEAL; stw = 700; }
    text(st, 134.6, vb - 0.35, 1.75, { mono: true, weight: stw, color: stc, alpha: 0.95 * pan });
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);

    const z = S.zoom;
    ctx.translate(W / 2, H * 0.56); ctx.scale(z, z); ctx.translate(-W / 2, -H * 0.56);

    cur = { b: breathAt(t), t };
    const scanY = lerp(-60, 40, S.scan);
    const scanPx = CY + scanY * SCL * u;

    drawCard(t);
    drawGrid(t);

    if (t > SCAN_DIM_AT && S.scan < 1) {
      const dimK = sm((t - SCAN_DIM_AT) / 0.40) * (1 - sm((t - 8.2) / 0.5));
      drawLungs(ctx, t, lerp(1, 0.34, dimK));
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, Math.max(0, scanPx)); ctx.clip();
      drawLungs(ctx, t, 1);
      ctx.restore();
    } else {
      drawLungs(ctx, t, 1);
    }

    drawArrival(t);
    drawTracer(t);
    drawScan(t, scanY);
    drawLandmarks(t, scanY);
    drawPanel(t, scanY);

    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }

  return { render };
}
