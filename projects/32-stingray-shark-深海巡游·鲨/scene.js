// ════════════════════════════════════════════════════════════════
//  深海巡游 · 鲨 · 无限循环（一轮 16 秒）—— 六芒星魔法阵 · 极光光柱 · 双鱼螺旋上升
//
//  [32] 白底回环版之后继续改：
//    · 去掉雷达扫描（扇形扫描线）
//    · 中心雷达环 → 六芒星魔法阵：外双环 + 细刻度 + 符文环（逆转）+ 六芒星
//      （顺转，六个顶点带小圆）+ 内接圆 + 小六芒星（逆转 2 圈）+ 阵心；
//      开场展开（0 → 1.6 s），收场合上（14.5 → 16 s）
//    · 阵心向上冲出一条极光光柱：冷色帘幕（薄荷青 → 电光蓝 → 冷紫）+ 白色光芯
//      + 上升光点；0.9 → 2.3 s 冲起，13.4 → 14.9 s 收回
//    · 遥测鳐、双髻鲨绕着光柱螺旋上升：从画面底外升到顶外，各绕 2 圈
//    · 一切周期量都是整轮周期 → 首尾无缝（首尾帧都是「空场」）
// ════════════════════════════════════════════════════════════════
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, TAU, rgba, outCubic } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { createRay, drawRay, CONFIG } from './ray.js';
import { createShark, drawShark, SHARK } from './shark.js';

export async function createScene(canvas, S) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originY: 0.70 });
  const k = u;

  const T = ACTS.结束;                  // 16 s
  const FLAPS = 16;                     // 遥测鳐每轮拍动次数（整数）
  const BEATS = 8;                      // 双髻鲨每轮摆尾次数（整数，0.5 Hz 更从容流畅）

  const ray = createRay(CONFIG);
  const shark = createShark(SHARK);

  const wrap = t => ((t % T) + T) % T;
  const SHOW_RAY = false;               // 只要鲨鱼绕极光旋转上升（鳐鱼不画）

  const BG = '#FFFFFF';
  const INK = '#33383E';                // 墨色（同 26 / 28 的 HUD 与之前雷达环的颜色）
  const [CX, CY] = iso(0, 0, 0);        // 阵心（地面原点）在屏幕上的位置
  const GROUND_K = 4.63 / 8.018;        // 地面圆投影的纵横比 ≈ 0.577

  // ── 干净冷色系（薄荷青 → 电光蓝 → 冷紫）
  const C_MINT = '#3DDBD9';
  const C_CYAN = '#33B1FF';
  const C_BLUE = '#4589FF';
  const C_VIOLET = '#8A3FFC';
  const C_LAV = '#BE95FF';

  // ── 时间轴（不做收口：法阵展开后一直开着，光柱冲起后一直在，片尾不消失）
  const OPEN_T1 = 0.7;                  // 魔法阵展开：0 → 0.7 s
  const PIL_UP0 = 0.1, PIL_UP1 = 1.2;   // 光柱冲起
  const FISH_T0 = 0.0, FISH_T1 = 14.8;  // 遥测鳐螺旋上升的时间窗（和魔法阵同时开始，边开启边进场）

  // ── 收尾：鲨鱼快到顶时，魔法阵收拢 → 整体从底部往上飘走并消失（光柱同步淡出）
  const END_G0 = 11.8, END_G1 = 13.2;    // 收拢
  const END_L0 = 13.2, END_L1 = 15.5;    // 上移 + 淡出
  const sstep = x => x * x * (3 - 2 * x);
  function endAt(tt) {
    const g = clamp((tt - END_G0) / (END_G1 - END_G0));
    const l = clamp((tt - END_L0) / (END_L1 - END_L0));
    const fade = 1 - sstep(clamp((l - 0.42) / 0.58));
    return {
      scale: lerp(1, 0.30, sstep(g)),         // 收拢到阵心
      rise: (CY + 140) * l * l,               // 从阵心（y≈871）加速往上移出画面
      fade,                                   // 后段淡出
    };
  }

  const openAt = tt => tt < OPEN_T1 ? outCubic(tt / OPEN_T1) : 1;
  const pillarAt = tt => tt < PIL_UP0 ? 0
    : tt < PIL_UP1 ? outCubic((tt - PIL_UP0) / (PIL_UP1 - PIL_UP0)) : 1;

  // ── 符文（本地坐标：x 切向 −0.5..0.5，y 径向 −0.5..0.5，y 正 = 朝外）
  const GLYPHS = [
    [[[-0.32, -0.5], [0, 0.5], [0.32, -0.5]], [[-0.18, -0.12], [0.18, -0.12]]],            // A
    [[[-0.3, 0.5], [-0.3, -0.5], [0.3, -0.5]], [[-0.3, 0.02], [0.16, 0.02]]],              // F
    [[[-0.3, 0.5], [0.3, -0.5]], [[0.3, 0.5], [-0.3, -0.5]]],                              // X
    [[[0, 0.5], [0.32, 0], [0, -0.5], [-0.32, 0], [0, 0.5]]],                              // 菱
    [[[-0.3, 0.5], [0.3, 0.5]], [[0, 0.5], [0, -0.5]], [[-0.18, -0.5], [0.18, -0.5]]],     // I
    [[[-0.3, 0.5], [0, 0], [0.3, 0.5]], [[0, 0], [0, -0.5]]],                              // Y
    [[[-0.3, 0.5], [-0.3, -0.5]], [[0.3, 0.5], [0.3, -0.5]], [[-0.3, 0], [0.3, 0]]],       // H
    [[[-0.3, 0.5], [0.3, 0.5], [-0.3, -0.5], [0.3, -0.5]]],                               // Z
  ];

  // ── 魔法阵：六芒星阵（地面等距平面）—— 单色墨线（同之前雷达的颜色），无光晕
  function drawMandala(tt, open, fade = 1, scale = 1, rise = 0) {
    if (open < 0.002 || fade <= 0.002) return;
    const a = (tt / T) * TAU;
    const R = 40 * open;              // 外环半径（世界单位）
    const lw = Math.max(0.7, 0.15 * u);
    const P2 = (rad, th) => iso(Math.cos(th) * rad, 0, Math.sin(th) * rad);

    const circle = (rad, rot = 0) => {
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const [x, y] = P2(rad, rot + (i / 96) * TAU);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
    };
    const poly = (pts, close = true) => {
      ctx.beginPath();
      pts.forEach(([rad, th], i) => { const [x, y] = P2(rad, th); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      if (close) ctx.closePath();
      ctx.stroke();
    };

    ctx.save();
    ctx.translate(0, -rise);
    ctx.translate(CX, CY); ctx.scale(scale, scale); ctx.translate(-CX, -CY);

    ctx.save();
    ctx.strokeStyle = INK; ctx.fillStyle = INK;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';

    // 外双环
    ctx.lineWidth = lw * 1.9; ctx.globalAlpha = (0.62) * fade; circle(R); ctx.stroke();
    ctx.lineWidth = lw * 0.9; ctx.globalAlpha = (0.36) * fade; circle(R * 0.952); ctx.stroke();

    // 细刻度（外环与符文环之间，72 根，顺转 1 圈）
    for (let i = 0; i < 72; i++) {
      const th = a + (i / 72) * TAU, long = i % 6 === 0;
      const [x0, y0] = P2(R * 0.952, th), [x1, y1] = P2(R * (long ? 0.915 : 0.932), th);
      ctx.lineWidth = lw * 0.8; ctx.globalAlpha = (long ? 0.58 : 0.34) * fade;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }

    // 符文环（逆转 1 圈）
    {
      const NR = 32, r0 = R * 0.862, hs = R * 0.048, ws = R * 0.032;
      ctx.lineWidth = lw * 0.95; ctx.globalAlpha = (0.6) * fade;
      for (let i = 0; i < NR; i++) {
        const th = -a + (i / NR) * TAU;
        const er = [Math.cos(th), Math.sin(th)], et = [-Math.sin(th), Math.cos(th)];
        const g = GLYPHS[i % GLYPHS.length];
        for (const line of g) {
          ctx.beginPath();
          line.forEach(([gx, gy], j) => {
            const rad = r0 + gy * hs;
            const [x, y] = iso(er[0] * rad + et[0] * gx * ws, 0, er[1] * rad + et[1] * gx * ws);
            j ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          });
          ctx.stroke();
        }
      }
    }

    // 符文环内边界
    ctx.lineWidth = lw * 1.2; ctx.globalAlpha = (0.5) * fade; circle(R * 0.79); ctx.stroke();

    // 六芒星（两个三角，整体顺转 1 圈）
    {
      const rH = R * 0.752, rot = a + Math.PI / 2;
      ctx.lineWidth = lw * 1.6; ctx.globalAlpha = (0.62) * fade;
      poly([[rH, rot], [rH, rot + TAU / 3], [rH, rot + 2 * TAU / 3]], true);
      poly([[rH, rot + Math.PI / 3], [rH, rot + Math.PI], [rH, rot + Math.PI + TAU / 3]], true);
    }
    // 顶点小圆（跟着六芒星转）
    {
      const rH = R * 0.752, rot = a + Math.PI / 2;
      ctx.lineWidth = lw * 1.1; ctx.globalAlpha = (0.55) * fade;
      for (let i = 0; i < 6; i++) {
        const th = rot + i * TAU / 6;
        const [vx, vz] = [Math.cos(th) * rH, Math.sin(th) * rH];
        const rr = R * 0.040;
        ctx.beginPath();
        for (let j = 0; j <= 20; j++) {
          const t2 = (j / 20) * TAU;
          const [x, y] = iso(vx + Math.cos(t2) * rr, 0, vz + Math.sin(t2) * rr);
          j ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.closePath(); ctx.stroke();
      }
    }

    // 六芒星内接圆
    ctx.lineWidth = lw * 1.0; ctx.globalAlpha = (0.35) * fade; circle(R * 0.652); ctx.stroke();

    // 小六芒星（逆转 2 圈）+ 外圈
    {
      const rS = R * 0.36, rot = -a * 2;
      ctx.lineWidth = lw * 1.3; ctx.globalAlpha = (0.55) * fade;
      poly([[rS, rot], [rS, rot + TAU / 3], [rS, rot + 2 * TAU / 3]], true);
      poly([[rS, rot + Math.PI / 3], [rS, rot + Math.PI], [rS, rot + Math.PI + TAU / 3]], true);
      ctx.lineWidth = lw * 0.9; ctx.globalAlpha = (0.35) * fade; circle(R * 0.40); ctx.stroke();
    }

    // 阵心圆 + 中心点
    ctx.lineWidth = lw * 1.4; ctx.globalAlpha = (0.6) * fade; circle(R * 0.135); ctx.stroke();
    ctx.globalAlpha = (0.7) * fade;
    ctx.beginPath(); ctx.arc(CX, CY, R * 0.030 * u * 1.2, 0, TAU); ctx.fill();
    ctx.restore();

    // 展开时的一圈扩散光环
    if (open < 0.999) {
      ctx.save();
      ctx.strokeStyle = INK; ctx.lineWidth = lw * 2.0; ctx.globalAlpha = ((1 - open) * 0.5) * fade;
      circle(R * 1.10 + 4); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ── 极光光柱（从阵心竖直冲上去；细长冷色帘幕，摆动与亮度带都向上流动）
  const PIL_H = 900;                    // 光柱满高（px，从阵心算起，超过画面顶）
  const AURORA = [
    { x0: -28, sw: 12, cyc: 2, ph: 0.0, kY: 5.0, w: 20, col: C_MINT,   a: 0.30, kB: 6.0, cb: 1, pb: 0.4 },
    { x0: -19, sw: 16, cyc: 3, ph: 1.7, kY: 5.8, w: 16, col: C_CYAN,   a: 0.30, kB: 7.0, cb: 2, pb: 1.9 },
    { x0: -10, sw: 14, cyc: 2, ph: 0.6, kY: 4.4, w: 22, col: C_BLUE,   a: 0.30, kB: 5.4, cb: 1, pb: 3.0 },
    { x0:  -2, sw: 18, cyc: 3, ph: 3.1, kY: 6.2, w: 18, col: '#5B7CFF', a: 0.28, kB: 7.4, cb: 2, pb: 0.8 },
    { x0:   7, sw: 15, cyc: 2, ph: 2.2, kY: 4.8, w: 20, col: '#6F6BFF', a: 0.28, kB: 6.2, cb: 1, pb: 4.1 },
    { x0:  15, sw: 13, cyc: 3, ph: 4.4, kY: 5.4, w: 18, col: C_VIOLET, a: 0.28, kB: 6.8, cb: 2, pb: 2.6 },
    { x0:  24, sw: 11, cyc: 2, ph: 5.2, kY: 6.6, w: 16, col: '#82CFFF', a: 0.26, kB: 8.0, cb: 1, pb: 5.0 },
    { x0:  30, sw: 10, cyc: 3, ph: 1.1, kY: 5.6, w: 14, col: C_LAV,    a: 0.26, kB: 7.0, cb: 2, pb: 3.6 },
  ];

  function ribbonPath(rb, tt, wMul) {
    const a = (tt / T) * TAU;
    const N = 26;
    const xs = new Float32Array(N + 1), ws = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) {
      const v = i / N;
      // 摆动相位随高度滞后（kY·v − ωt）→ 波形向上流动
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

  // 沿柱高的基础亮度包络（0 底 → 1 顶）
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

    // 冷色帘幕：亮度沿高度做向上流动的明暗带（渐变多停点）
    const NS = 16;
    for (const rb of AURORA) {
      const g = ctx.createLinearGradient(0, CY, 0, CY - PIL_H);
      for (let j = 0; j <= NS; j++) {
        const v = j / NS;
        const flow = 0.60 + 0.40 * Math.sin(rb.kB * v - a * rb.cb + rb.pb);   // 向上流动的亮带
        g.addColorStop(v, rgba(rb.col, rb.a * layer * PIL_ENV(v) * flow * fade));
      }
      ctx.fillStyle = g;
      for (const [wm, fm] of [[1.0, 0.5], [0.55, 0.75], [0.25, 1.0]]) {
        ribbonPath(rb, tt, wm);
        ctx.globalAlpha = fm;
        ctx.fill();
      }
    }

    // 白色光芯（只在后层画一次）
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

  // ── 上升光点（小方块，沿光柱往上飘）
  const rnd = rng(132);
  const SPARK_COL = [C_MINT, C_CYAN, C_BLUE, '#7C6BFF', C_LAV, '#82CFFF'];
  const sparks = Array.from({ length: 48 }, () => ({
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

  // ── 遥测鳐：绕光柱螺旋上升（2 圈，小半径贴着光柱绕）；扇翅带动身体：升沉、俯仰、滚转、头摆、阵发-滑翔
  const RAY_ORB = { R: 16, alt0: -80, alt1: 166, th0: 0.9, laps: 2 };    // 0 s 就在画面底部露头，约 16.6 世界单位/s
  function pose(t) {
    const tt = wrap(t);
    const a = (tt / T) * TAU;
    const uu = clamp((tt - FISH_T0) / (FISH_T1 - FISH_T0));
    const th = RAY_ORB.th0 + a * RAY_ORB.laps;
    const phRaw = TAU * FLAPS * (tt / T);          // 扇翅相位：每轮 16 次（1 Hz）
    const ph = phRaw + 0.22 * Math.sin(phRaw);     // 下拍略快、上拍略慢（轻缓的划水节奏）
    const R = RAY_ORB.R * (1.06 - 0.12 * uu) + 0.4 * Math.sin(ph + 0.8);    // 螺旋半径随扇翅轻呼吸
    // 身体大致水平、只略抬头：朝向 = 圆的切线；翅膀上下扇动才是“游”的主要动作
    const vh = RAY_ORB.R * RAY_ORB.laps * TAU / T;
    const vz = (RAY_ORB.alt1 - RAY_ORB.alt0) / (FISH_T1 - FISH_T0);
    const climb = Math.atan2(vz, vh) * 0.32;
    return {
      x: Math.cos(th) * R,
      z: Math.sin(th) * R,
      alt: lerp(RAY_ORB.alt0, RAY_ORB.alt1, uu) + 0.7 * Math.sin(ph - 0.9) + 0.35 * Math.sin(a * 2 + 1.0),  // 下拍时身体轻轻升沉（不跳）
      yaw: th + Math.PI / 2 + 0.02 * Math.sin(ph + 1.3) + 0.015 * Math.sin(a + 0.7),                       // 头随扇翅轻摆
      pitch: climb + 0.035 * Math.sin(ph + 2.4) + 0.015 * Math.sin(a * 2 + 0.4),                            // 轻微俯仰
      roll: 0.18 + 0.05 * Math.sin(ph + 0.9) + 0.03 * Math.sin(a * 2 + 0.9),                                // 压翼入弯 + 随扇翅轻起伏
      amp: 1.35 + 0.45 * (0.5 + 0.5 * Math.sin(a * 2 + 0.6)) + 0.12 * Math.sin(ph + 0.3),                   // 两翼轻扇 ±12–18 px
      curl: 0, curlSide: -1,
      phase: ph,
      breathe: 1 + Math.sin(a * 2 + 0.5) * 0.008,
    };
  }

  // ── 双髻鲨：绕光柱螺旋上升（2 圈，比鳐鱼早半拍、外圈），自己拐弯——身体弯进弯里 + 压坡
  const SHK_ORB = { R: 24, alt0: -82, alt1: 178, th0: 0.9 + Math.PI, laps: 2, t0: 0.0, t1: 15.2 };    // 绕柱半径收小到 24、每轮 2 圈（45°/s），旋转感更强；屏幕高度仍单调上升
  const SHARK_BEND = 0.37;               // 身体弯曲跟轨道曲率的比例（1 = 完全贴弧；R 变小后按同弯曲角折算）
  function sharkPose(t) {
    const tt = wrap(t);
    const a = (tt / T) * TAU;
    const uu = clamp((tt - SHK_ORB.t0) / (SHK_ORB.t1 - SHK_ORB.t0));
    const th = SHK_ORB.th0 + a * SHK_ORB.laps;
    const alt = lerp(SHK_ORB.alt0, SHK_ORB.alt1, uu);
    const R = SHK_ORB.R * (1.08 - 0.16 * uu);
    const Rf = R / SHARK_BEND;
    const r0x = Math.cos(th), r0z = Math.sin(th), t0x = -r0z, t0z = r0x;
    // 转弯姿态：头先探进弯里（相对切线朝圆心偏一点）；压坡入弯（内侧向下倾）
    const lead = 0.34 + 0.07 * Math.sin(th + 0.5);     // 头更明显地探进弯里
    const bank = 0.24 + 0.05 * Math.sin(th + 1.1);     // 压坡（收小：与俯仰叠加时不会转到纯侧面）
    // 抬头角 = 螺旋线的上升角（头指向真正前进的方向）
    const vh = SHK_ORB.R * SHK_ORB.laps * TAU / T;
    const vz = (SHK_ORB.alt1 - SHK_ORB.alt0) / (SHK_ORB.t1 - SHK_ORB.t0);
    const climb = Math.atan2(vz, vh) * 0.36;          // 抬头角约 15°：既顺着爬升方向，又不会转到纯侧面变细
    const cp = Math.cos(climb), sp = Math.sin(climb);
    const cyw = Math.cos(lead), syw = Math.sin(lead);
    const cb = Math.cos(bank), sb = Math.sin(bank);
    const place = (ax, z, h) => {
      // 俯仰：绕身轴侧向轴抬头（ax 朝鼻尖为正，h 向上）
      const axp = ax * cp - h * sp;
      const hp = ax * sp + h * cp;
      // 压坡：绕身轴转 bank（内侧 +z 向下）
      const hb = hp * cb - z * sb;
      const zb = hp * sb + z * cb;
      const d = axp / Rf;
      const rr = Rf - zb;
      // 沿弧站位（相对身体中心：径向 vr、切向 vt），再整体转过 lead
      let vr = -Rf + rr * Math.cos(d), vt = rr * Math.sin(d);
      const pr = vr * cyw - vt * syw, pt = vr * syw + vt * cyw;
      const X = R * r0x + pr * r0x + pt * t0x;
      const Z = R * r0z + pr * r0z + pt * t0z;
      return iso(X, alt + hb, Z);
    };
    const [sx, sy] = iso(R * r0x, alt, R * r0z);
    const depth = R * (Math.cos(th) + Math.sin(th));       // >0 近侧（光柱前），<0 远侧（光柱后）
    return { phase: TAU * BEATS * (tt / T), place, sx, sy, depth };
  }

  // ── HUD 读数（同 26 遥测鳐的标注风格）：追踪角框 + 型号 + X / Y 坐标 + 底部追踪状态
  const MONO = (px, w = 500) => `${w} ${px}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
  function drawHud(tt) {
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

    // 遥测鳐
    if (SHOW_RAY) {
      const rp = pose(tt);
      const [rsx, rsy] = iso(rp.x, rp.alt, rp.z);
      tag(rsx, rsy, 'RAJ-32');
    }

    // 双髻鲨
    const sp = sharkPose(tt);
    tag(sp.sx, sp.sy, 'SHK-32');

    // 左下角追踪状态
    ctx.globalAlpha = 0.72;
    ctx.fillText(SHOW_RAY ? 'TRACKING 02' : 'TRACKING 01', 34 * u, H - 40 * u);
    ctx.fillText(SHOW_RAY
      ? `λ ${(CONFIG.k / TAU * 2).toFixed(2)}L   f ${(FLAPS / T).toFixed(2)}Hz`
      : `λ ${(SHARK.waves).toFixed(2)}L   f ${(BEATS / T).toFixed(2)}Hz`, 34 * u, H - 40 * u + fs * 1.6);

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    const tt = wrap(t);
    const open = openAt(tt);
    const pil = pillarAt(tt);
    const es = endAt(tt);                 // 收尾：魔法阵收拢 → 上移消失

    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);

    // 等距网格（静止）
    drawIsoGrid(ctx, iso, u, { extent: 82, step: 7, alpha: 0.8 });

    // 六芒星魔法阵（地面）
    drawMandala(tt, open, es.fade, es.scale, es.rise);

    // 按深度分前后 —— 绕到光柱远侧（X+Z < 0）的在光柱后面，近侧的在光柱前面
    const sp = sharkPose(tt);
    const sharkFar = sp.depth < 0;
    const rp = SHOW_RAY ? pose(tt) : null;
    const rayFar = SHOW_RAY && (rp.x + rp.z) < 0;

    // 远侧（光柱后）的鱼先画
    if (sharkFar) drawShark(ctx, shark, sp, k);
    if (SHOW_RAY && rayFar) drawRay(ctx, ray, rp, k, S, iso);

    // 极光光柱（整根一次画完）
    if (pil > 0.002) drawPillar(tt, pil, 0.85, es.fade);

    // 近侧（光柱前）的鱼后画：双髻鲨在下、遥测鳐在上
    if (!sharkFar) drawShark(ctx, shark, sp, k);
    if (SHOW_RAY && !rayFar) drawRay(ctx, ray, rp, k, S, iso);

    // 上升光点 + HUD 读数（RAJ-32 / SHK-32 + X / Y 坐标 + TRACKING）
    if (pil > 0.002) drawSparks(tt, pil, es.fade);
    drawHud(tt);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  }

  return { render };
}
