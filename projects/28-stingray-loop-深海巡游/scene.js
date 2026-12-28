// ════════════════════════════════════════════════════════════════
//  深海巡游 · 无限循环（一轮 16 秒）
//
//  一条点阵鱼（骨骼映在身上）不断往深处下潜：
//    · 深度 0 → 1200 m 一轮走完，读数 0000 → 1200 翻回 0000
//    · 水压 1 → 121 atm（每 10 m 加 1 个大气压），读数 + 压力条
//    · 越深越暗：背景由白转深蓝，网格、雷达环、HUD 一起转成冷色
//    · 越深越亮的是「生物光」：鱼身后的光晕越来越大，海雪粒子越来越多
//    · 拍动每轮整数 16 次；下潜强度、速度、深度都是整轮周期
//    · 片尾最后 1 秒把光线收回到水面亮度，让循环接得上
// ════════════════════════════════════════════════════════════════
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, TAU } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { createRay, drawRay, CONFIG } from './ray.js';
import { createSkeleton, drawBones } from './bones.js';

const MONO = (px, w = 500) => `${w} ${px}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
const mix = (a, b, k) => `rgb(${Math.round(lerp(a[0], b[0], k))},${Math.round(lerp(a[1], b[1], k))},${Math.round(lerp(a[2], b[2], k))})`;

export async function createScene(canvas, S) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originY: 0.70 });
  const k = u;

  const T = ACTS.结束;                  // 16s
  const DEPTH = 1200;                   // 每轮下潜 1200 m
  const FLAPS = 16;                     // 每轮拍动次数（整数 → 循环无缝）

  const ray = createRay(CONFIG);
  const skel = createSkeleton(ray);

  // ── 时间折进 [0, T)：保证任意 t 与 t+T 完全相同
  const wrap = t => ((t % T) + T) % T;

  // ── 下潜强度 0..1：平游 → 压头 → 全力下潜 → 收平
  const diveAt = t => {
    const x = wrap(t) / T;
    if (x < 0.08) return 0;
    if (x < 0.22) return ss(clamp((x - 0.08) / 0.14));
    if (x < 0.80) return 1;
    return 1 - ss(clamp((x - 0.80) / 0.20));
  };

  // ── 拍动频率随下潜加快，整轮相位积分成整数圈
  const hzShapeAt = t => 0.70 + 0.60 * diveAt(t);
  const NPH = 480;
  const PHT = new Float64Array(NPH + 1);
  for (let i = 1; i <= NPH; i++) PHT[i] = PHT[i - 1] + hzShapeAt(((i - 0.5) / NPH) * T);
  const phaseAt = t => {
    const x = clamp(wrap(t) / T) * NPH, i = Math.floor(x), f = x - i;
    return TAU * FLAPS * (PHT[i] + (PHT[Math.min(NPH, i + 1)] - PHT[i]) * f) / PHT[NPH];
  };

  // ── 速度 → 深度：平游慢、下潜快；积分表整轮归一化到正好 1200 m
  const shapeAt = t => 0.30 + 2.30 * diveAt(t);
  const NSP = 480;
  const SPT = new Float64Array(NSP + 1);
  for (let i = 1; i <= NSP; i++) SPT[i] = SPT[i - 1] + shapeAt(((i - 0.5) / NSP) * T);
  const totalShape = SPT[NSP];
  const meanShape = totalShape / NSP;      // 每步累加没乘 dt，这里按采样数取平均
  const depthAt = t => {
    const x = clamp(wrap(t) / T) * NSP, i = Math.floor(x), f = x - i;
    const acc = SPT[i] + (SPT[Math.min(NSP, i + 1)] - SPT[i]) * f;
    return DEPTH * acc / totalShape;
  };
  const speedAt = t => (DEPTH / T) * shapeAt(t) / meanShape;   // m/s

  // ── 越深越暗：dn 0（水面，白）→ 1（深海，暗）
  //    最后 0.9 秒把光线收回水面亮度，循环点自然接上
  const darkAt = t => {
    const x = wrap(t) / T;
    const dp = depthAt(t) / DEPTH;
    const back = 1 - ss(clamp((x - 0.945) / 0.055));
    return ss(clamp(dp * 1.15)) * back;
  };

  // ── 阵发-滑翔（整轮周期）
  const glideAt = t => {
    const a = (wrap(t) / T) * TAU;
    const beat = 0.5 + 0.35 * Math.sin(a + 0.6) + 0.15 * Math.sin(a * 2 + 2.3);
    return ss(clamp((beat - 0.22) / 0.60));
  };

  // ── 海雪：越深越多，整轮整数次上飘
  const rnd = rng(77);
  const snow = Array.from({ length: 170 }, () => ({
    x: rnd() * W, y0: rnd() * H, m: 1 + Math.floor(rnd() * 2),
    s: 1.2 + rnd() * 2.4, ph: rnd() * TAU, a: 0.35 + rnd() * 0.65,
  }));

  // ── 颜色：亮处（近黑）→ 暗处（冷白蓝）
  const INK_L = [51, 56, 62];
  const INK_D = [178, 206, 232];
  const BG_L = [255, 255, 255];
  const BG_D = [8, 17, 30];

  // ── 鱼的姿态：朝向画面正下方（yaw = π/4），下潜时压头、拍得更猛
  function pose(t) {
    const a = (wrap(t) / T) * TAU;
    const g = glideAt(t);
    const dv = diveAt(t);
    return {
      x: Math.sin(a * 2 + 0.3) * 1.1,
      z: Math.sin(a + 1.2) * 1.1,
      alt: 47 + Math.sin(a) * 3.4 + Math.sin(a * 2 + 1.0) * 1.2 - dv * 5.0,
      yaw: Math.PI / 4 + Math.sin(a + 0.7) * 0.04,
      pitch: 0.02 - 0.38 * dv + Math.sin(a + 0.4) * 0.03,
      roll: Math.sin(a * 2 + 0.9) * 0.05,
      amp: 0.16 + 0.95 * clamp(0.45 * g + 0.95 * dv),
      curl: 0,
      curlSide: -1,
      phase: phaseAt(t),
      breathe: 1 + Math.sin(a * 2 + 0.5) * 0.008,
    };
  }

  // ── 海床：固定不动的雷达环
  function drawRing(t, ink, fade) {
    const hub = { x: 0, z: 0 };
    const path = rad => {
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const th = (i / 96) * TAU;
        const [x, y] = iso(hub.x + Math.cos(th) * rad, 0, hub.z + Math.sin(th) * rad);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
    };

    ctx.save();
    ctx.lineWidth = Math.max(0.6, 0.14 * u);
    ctx.strokeStyle = ink;

    ctx.globalAlpha = 0.46 * fade; path(36); ctx.stroke();
    ctx.globalAlpha = 0.28 * fade; path(21); ctx.stroke();
    ctx.globalAlpha = 0.34 * fade;
    ctx.setLineDash([2.2 * u, 4.4 * u]);
    path(28); ctx.stroke();
    ctx.setLineDash([]);

    ctx.globalAlpha = 0.52 * fade;
    for (let i = 0; i < 36; i++) {
      const th = (i / 36) * TAU, long = i % 3 === 0;
      const r0 = 36, r1 = 36 - (long ? 3.4 : 1.9) * (i % 2 ? 0.6 : 1);
      const [x0, y0] = iso(hub.x + Math.cos(th) * r0, 0, hub.z + Math.sin(th) * r0);
      const [x1, y1] = iso(hub.x + Math.cos(th) * r1, 0, hub.z + Math.sin(th) * r1);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }

    // 扫描扇形：整轮转一圈
    const sweep = (wrap(t) / T) * TAU;
    const trail = 16;
    for (let i = 0; i < trail; i++) {
      const th = sweep - i * 0.022;
      ctx.globalAlpha = 0.40 * fade * Math.pow(1 - i / trail, 2);
      ctx.lineWidth = Math.max(0.5, 0.16 * u);
      const [x0, y0] = iso(hub.x, 0, hub.z);
      const [x1, y1] = iso(hub.x + Math.cos(th) * 36, 0, hub.z + Math.sin(th) * 36);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ── 生物光：越深越亮，衬在鱼身后
  function drawGlow(t, p, dn) {
    if (dn < 0.01) return;
    const [sx, sy] = iso(p.x, p.alt, p.z);
    const R = 200 + 90 * dn;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, R);
    g.addColorStop(0, `rgba(96,158,255,${0.34 * dn})`);
    g.addColorStop(0.45, `rgba(58,112,224,${0.13 * dn})`);
    g.addColorStop(1, 'rgba(58,112,224,0)');
    ctx.save();
    ctx.fillStyle = g;
    ctx.fillRect(sx - R, sy - R, R * 2, R * 2);
    ctx.restore();
  }

  // ── 海雪：越深越密
  function drawSnow(t, dn) {
    if (dn < 0.02) return;
    const tt = wrap(t) / T;
    ctx.save();
    ctx.fillStyle = '#BFD8EE';
    for (const s of snow) {
      const yy = (((s.y0 - tt * s.m * H) % H) + H) % H;
      const xx = s.x + Math.sin(tt * TAU + s.ph) * 10;
      ctx.globalAlpha = s.a * 0.55 * dn;
      ctx.fillRect(xx - s.s / 2, yy - s.s / 2, s.s, s.s);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ── 侧边深度 HUD：大读数 + 水压 + 刻度带
  function drawHUD(t, ink, dn) {
    const d = depthAt(t);
    const press = 1 + d / 10;                      // 1 → 121 atm
    const px = W - 70;                             // 刻度带竖线 x
    const yTop = 380, yBot = 880;
    const yPtr = (yTop + yBot) / 2;
    const pxPerM = (yBot - yTop) / DEPTH;

    ctx.save();
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';

    // ── 大读数 0000 → 1200
    ctx.font = MONO(88, 700);
    ctx.globalAlpha = 0.94;
    ctx.fillText(String(Math.floor(d) % DEPTH).padStart(4, '0'), px - 4, 232);
    ctx.textAlign = 'left';
    ctx.font = MONO(22, 500);
    ctx.globalAlpha = 0.62;
    ctx.fillText('m', px + 6, 232);

    ctx.textAlign = 'right';
    ctx.font = MONO(15, 500);
    ctx.globalAlpha = 0.6;
    ctx.fillText('DEPTH', px - 4, 150);

    // ── 水压
    ctx.font = MONO(19, 500);
    ctx.globalAlpha = 0.78;
    ctx.fillText(`PRESSURE  ${Math.round(press)} atm`, px - 4, 288);

    // 压力条
    const bw = 210, bx = px - 4 - bw, by = 302;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(bx, by, bw, 3);
    ctx.globalAlpha = 0.8;
    ctx.fillRect(bx, by, bw * clamp((press - 1) / 120), 3);

    // ── 下潜速度
    ctx.font = MONO(19, 500);
    ctx.globalAlpha = 0.7;
    ctx.fillText(`DESCENT  ${speedAt(t).toFixed(1)} m/s`, px - 4, 344);

    // ── 刻度带
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = Math.max(0.6, 0.14 * u);
    ctx.beginPath(); ctx.moveTo(px, yTop); ctx.lineTo(px, yBot); ctx.stroke();

    ctx.save();
    ctx.beginPath(); ctx.rect(px - 130, yTop, 150, yBot - yTop); ctx.clip();

    const v0 = Math.floor((d - 600) / 100) * 100;
    for (let v = v0; v <= d + 600; v += 100) {
      if (v < 0 || v > DEPTH) continue;
      const y = yPtr + (v - d) * pxPerM;
      if (y < yTop - 8 || y > yBot + 8) continue;
      const edge = Math.max(0, Math.min(1, (y - yTop) / 26, (yBot - y) / 26));
      if (edge <= 0.001) continue;
      const major = v % 200 === 0;
      ctx.globalAlpha = (major ? 0.62 : 0.34) * edge;
      ctx.lineWidth = Math.max(0.6, 0.14 * u);
      ctx.beginPath();
      ctx.moveTo(px, y);
      ctx.lineTo(px - (major ? 22 : 12), y);
      ctx.stroke();
      if (major) {
        ctx.globalAlpha = 0.55 * edge;
        ctx.font = MONO(17, 500);
        ctx.textAlign = 'right';
        ctx.fillText(String(v).padStart(4, '0'), px - 30, y + 6);
        ctx.textAlign = 'left';
      }
    }
    ctx.restore();

    // ── 指针
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(px + 2, yPtr);
    ctx.lineTo(px + 18, yPtr - 8);
    ctx.lineTo(px + 18, yPtr + 8);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;

    const tt = wrap(t);
    const dn = darkAt(tt);
    // 墨色在背景明度过中点后快速翻成冷白，避免中途灰字压灰底
    const ink = mix(INK_L, INK_D, ss(clamp((dn - 0.47) / 0.05)));
    const bg = mix(BG_L, BG_D, dn);

    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    // 网格：跟着深度上滚（整格对齐），越深越淡
    const scroll = (depthAt(tt) / DEPTH) * 14 * u;
    ctx.save();
    ctx.translate(0, -scroll);
    drawIsoGrid(ctx, iso, u, { extent: 82, step: 7, alpha: 0.8 * (1 - 0.78 * dn) });
    ctx.restore();

    // 海床：固定不动的雷达环，越深越淡
    drawRing(tt, ink, 1 - 0.62 * dn);

    // 海雪
    drawSnow(tt, dn);

    // 鱼：生物光 + 点阵 + 骨骼
    const p = pose(tt);
    drawGlow(tt, p, dn);
    drawRay(ctx, ray, p, k, S, iso);
    drawBones(ctx, skel, p, k, iso, 0.8);

    // 侧边 HUD
    drawHUD(tt, ink, dn);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  }

  return { render };
}
