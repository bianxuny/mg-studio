// ════════════════════════════════════════════════════════════════
//  屏幕内容：把 26 遥测鳐 改写到 M5StickS3 的 1.14" 竖屏
//  · 物理分辨率 135×240，这里按 2× 画（270×480）做屏幕贴图，3D 里更干净
//  · 复用 26 的 ray.js（点阵机体 / 鳍波 / 尾巴）+ timeline.js（ACT 状态）
//  · 重新排了竖屏航线与 HUD 位置；最后压一层 LCD 像素栅格
//  render(t) 纯函数
// ════════════════════════════════════════════════════════════════
import { createRay, placeRay, drawRay, CONFIG as RAY_CONFIG } from '../../core/elements/stingray.js';
// 与 26 一致：小幅拍动（0.92），屏幕里点阵小，幅度大了会糊
const CONFIG = { ...RAY_CONFIG, amp: 0.92 };
import { ACTS, createState, buildTimeline } from '../26-stingray-遥测鳐/timeline.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { clamp, lerp, ss, TAU } from '../../core/math.js';

const HUD = '#33383E';
const WHITE = '#FFFFFF';
export const SCREEN_W = 270, SCREEN_H = 480;   // = 135×240 @2x

export function createScreen26(canvas) {
  const W = canvas.width, H = canvas.height;
  const ctx = canvas.getContext('2d');

  const S = createState();
  const { tl } = buildTimeline(S);
  tl.pause();

  const { iso, u } = createIso(W, H, { originY: 0.52 });
  const ZOOM = 1.0;
  const ray = createRay(CONFIG);
  const rayB = createRay({ ...CONFIG, seed: 141, span: 15, len: 24, tail: 14 });
  const rayC = createRay({ ...CONFIG, seed: 205, span: 18, len: 29, tail: 17 });

  const beatAt = t => 0.5 + 0.35 * Math.sin(t * 0.52 + 0.6) + 0.15 * Math.sin(t * 1.17 + 2.3);
  const glideAt = t => ss(clamp((beatAt(t) - 0.22) / 0.60));

  const DUR = ACTS.结束;
  const hzAt = t => CONFIG.hz * (0.70 + 0.50 * glideAt(t))
    * (1 + 0.55 * ss(clamp((t - 16.2) / 0.5)) * (1 - ss(clamp((t - 17.8) / 1.0))));
  const NPH = Math.ceil(DUR * 480);
  const PH = new Float64Array(NPH + 1);
  for (let i = 1; i <= NPH; i++) PH[i] = PH[i - 1] + hzAt((i - 0.5) * DUR / NPH) * TAU * (DUR / NPH);
  const phaseAt = t => {
    const x = clamp(t / DUR) * NPH, i = Math.floor(x), f = x - i;
    return lerp(PH[i], PH[Math.min(NPH, i + 1)], f);
  };

  // 竖屏航线：从左上进场 → 斜向右下，全程在 135×240 屏内
  const ROUTE_KEYS = [
    [0, -110, -50, 34], [3.2, -78, -28, 32], [6.6, -40, -8, 30], [10.2, -4, 10, 28],
    [13.4, 24, 30, 26], [16.6, 48, 44, 24], [19.6, 68, 60, 22], [24, 100, 78, 20],
  ];

  function crPos(kf, t) {
    const n = kf.length;
    if (t <= kf[0][0]) return { x: kf[0][1], z: kf[0][2], alt: kf[0][3] };
    if (t >= kf[n - 1][0]) { const l = kf[n - 1]; return { x: l[1], z: l[2], alt: l[3] }; }
    let i = 0;
    while (i < n - 2 && t > kf[i + 1][0]) i++;
    const p0 = kf[Math.max(0, i - 1)], p1 = kf[i], p2 = kf[i + 1], p3 = kf[Math.min(n - 1, i + 2)];
    const uu = (t - p1[0]) / (p2[0] - p1[0]);
    const cr = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * uu
      + (2 * a - 5 * b + 4 * c - d) * uu * uu + (-a + 3 * b - 3 * c + d) * uu * uu * uu);
    return { x: cr(p0[1], p1[1], p2[1], p3[1]), z: cr(p0[2], p1[2], p2[2], p3[2]), alt: cr(p0[3], p1[3], p2[3], p3[3]) };
  }

  function poseOn(t, opt = {}) {
    const s = t - (opt.delay ?? 0);
    const pos = crPos(ROUTE_KEYS, s);
    const ahead = crPos(ROUTE_KEYS, s + 0.08);
    const far = crPos(ROUTE_KEYS, s + 0.30);
    let tx = ahead.x - pos.x, tz = ahead.z - pos.z;
    const tl0 = Math.hypot(tx, tz) || 1; tx /= tl0; tz /= tl0;
    const lane = opt.lane ?? 0;
    const x0 = pos.x - tz * lane, z0 = pos.z + tx * lane;
    const yaw = Math.atan2(tz, tx);
    const yaw2 = Math.atan2(far.z - pos.z, far.x - pos.x);
    const climb = (ahead.alt - pos.alt) / 0.08;
    const dy = ((yaw2 - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const g = glideAt(t + (opt.to ?? 0));
    const dashD = opt.dash ? (S.dash ?? 0) * 10 : 0;
    return {
      x: x0 + Math.cos(yaw) * dashD,
      z: z0 + Math.sin(yaw) * dashD,
      alt: pos.alt,
      yaw,
      pitch: 0.02 + clamp(climb * 0.045, -0.20, 0.20),
      roll: clamp(-dy * 0.9, -0.42, 0.42) + Math.sin(phaseAt(t) * 0.55 + (opt.to ?? 0)) * 0.03,
      amp: (S.amp ?? 1) * (0.28 + 0.72 * g),
      curl: S.curl ?? 0,
      curlSide: -1,
      phase: phaseAt(t) * (opt.pf ?? 1) + (opt.po ?? 0),
      breathe: 1 + Math.sin(t * 0.72 + 0.5) * 0.008,
    };
  }

  const mates = [
    { ray: rayB, a: 0.55, opt: { delay: 1.6, lane: 11, to: 1.9, pf: 0.92, po: 0.7 } },
    { ray: rayC, a: 0.68, opt: { delay: 3.2, lane: -11, to: 3.4, pf: 1.15, po: 2.2 } },
  ];
  const probes = [
    { t: 0.10, zeta: 0.00, dly: 0.00 }, { t: 0.32, zeta: -0.82, dly: 0.09 },
    { t: 0.32, zeta: 0.82, dly: 0.17 }, { t: 0.62, zeta: -0.46, dly: 0.25 },
    { t: 0.88, zeta: 0.10, dly: 0.33 },
  ];

  function drawRing(t) {
    const a0 = ss(clamp(S.enter * 1.4));
    if (a0 <= 0.001) return;
    const path = (rad) => {
      ctx.beginPath();
      for (let i = 0; i <= 72; i++) {
        const th = (i / 72) * TAU;
        const [x, y] = iso(Math.cos(th) * rad, 0, Math.sin(th) * rad);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
    };
    ctx.save();
    ctx.lineWidth = Math.max(0.9, 0.14 * u);
    ctx.strokeStyle = HUD;
    ctx.globalAlpha = 0.44 * a0; path(36); ctx.stroke();
    ctx.globalAlpha = 0.26 * a0; path(21); ctx.stroke();
    ctx.globalAlpha = 0.34 * a0; ctx.setLineDash([2.2 * u, 4.4 * u]); path(28); ctx.stroke(); ctx.setLineDash([]);
    ctx.globalAlpha = 0.5 * a0;
    for (let i = 0; i < 36; i++) {
      const th = (i / 36) * TAU, long = i % 3 === 0;
      const r0 = 36, r1 = 36 - (long ? 3.4 : 1.9) * (i % 2 ? 0.6 : 1);
      const [x0, y0] = iso(Math.cos(th) * r0, 0, Math.sin(th) * r0);
      const [x1, y1] = iso(Math.cos(th) * r1, 0, Math.sin(th) * r1);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    const sweep = t * 0.9, trail = 14;
    for (let i = 0; i < trail; i++) {
      const th = sweep - i * 0.024;
      ctx.globalAlpha = 0.38 * a0 * Math.pow(1 - i / trail, 2);
      ctx.lineWidth = Math.max(0.8, 0.16 * u);
      const [x0, y0] = iso(0, 0, 0);
      const [x1, y1] = iso(Math.cos(th) * 36, 0, Math.sin(th) * 36);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }

  function drawProbes(p) {
    if (S.track <= 0.001) return;
    const [tx, ty] = iso(0, 0, 0);
    const tk = ss(clamp((S.track - 0.12) / 0.5));
    ctx.save(); ctx.lineWidth = Math.max(0.9, 0.13 * u); ctx.strokeStyle = HUD;
    if (tk > 0) {
      const s = 8 * u, arm = s * 0.55;
      ctx.globalAlpha = 0.9 * tk;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const px = tx + dx * s, py = ty + dy * s;
        ctx.beginPath(); ctx.moveTo(px - dx * arm, py); ctx.lineTo(px, py); ctx.lineTo(px, py - dy * arm); ctx.stroke();
      }
      ctx.globalAlpha = 0.55 * tk;
      ctx.beginPath(); ctx.moveTo(tx - s * 0.34, ty); ctx.lineTo(tx + s * 0.34, ty);
      ctx.moveTo(tx, ty - s * 0.34); ctx.lineTo(tx, ty + s * 0.34); ctx.stroke();
    }
    for (const pr of probes) {
      const kk = ss(clamp((S.track - pr.dly) / 0.42)); if (kk <= 0) continue;
      const hw = ray.span * Math.max(0.02, 0.34 * Math.sin(Math.PI * clamp(pr.t)));
      const [sx, sy] = placeRay(ray, p, { t: pr.t, zeta: pr.zeta, z: pr.zeta * hw, d: pr.t * ray.L }, iso.u, iso);
      const g = 8.5 * u * (0.8 + 0.2 * kk), arm = 3 * u * kk;
      ctx.globalAlpha = 0.26 * kk;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(lerp(sx, tx, 0.84), lerp(sy, ty, 0.84)); ctx.stroke();
      ctx.globalAlpha = 0.78 * kk;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const px = sx + dx * g, py = sy + dy * g;
        ctx.beginPath(); ctx.moveTo(px - dx * arm, py); ctx.lineTo(px, py); ctx.lineTo(px, py - dy * arm); ctx.stroke();
      }
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }

  function drawLabels(p, t) {
    if (S.track <= 0.001) return;
    const kk = ss(clamp((S.track - 0.1) / 0.55));
    const [sx, sy] = iso(p.x, p.alt, p.z);
    const fs = 15;
    ctx.save();
    ctx.fillStyle = HUD; ctx.font = `700 ${fs}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.92 * kk;
    ctx.fillText('RAJ-26', 14, 28);
    ctx.font = `500 ${fs - 2}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
    ctx.globalAlpha = 0.8 * kk;
    ctx.fillText(`X ${Math.round(sx * 10)}  Y ${Math.round(sy * 10)}`, 14, 28 + fs * 1.45);
    ctx.fillText('TRACKING 05', 14, H - 44);
    ctx.fillText(`λ ${(CONFIG.k / TAU * 2).toFixed(2)}L  f ${hzAt(t).toFixed(2)}Hz`, 14, H - 24);
    ctx.restore(); ctx.globalAlpha = 1;
  }

  // LCD 像素栅格（2× 画布 → 每 2px 一个物理像素）
  const mkGrid = document.createElement('canvas'); mkGrid.width = W; mkGrid.height = H;
  {
    const g = mkGrid.getContext('2d');
    g.fillStyle = 'rgba(8,14,24,0.07)';
    for (let y = 0; y < H; y += 2) g.fillRect(0, y, W, 0.7);
    for (let x = 0; x < W; x += 2) g.fillRect(x, 0, 0.7, H);
  }

  function render(t) {
    const tt = ((t % DUR) + DUR) % DUR;
    tl.time(tt);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = WHITE; ctx.fillRect(0, 0, W, H);

    const p = poseOn(tt, { dash: true });
    ctx.save();
    ctx.translate(W / 2, H * 0.52); ctx.scale(ZOOM * (S.zoom ?? 1), ZOOM * (S.zoom ?? 1)); ctx.translate(-W / 2, -H * 0.52);
    S.dotSize = 0.58;                                   // 小屏上点要更细，才读得出半调
    drawIsoGrid(ctx, iso, u, { extent: 82, step: 7, alpha: 0.8 });
    drawRing(tt);
    for (const m of mates) drawRay(ctx, m.ray, poseOn(tt, m.opt), u, S, iso, m.a);
    drawRay(ctx, ray, p, u, S, iso);
    ctx.restore();
    drawProbes(p);
    drawLabels(p, tt);

    ctx.globalAlpha = 1; ctx.drawImage(mkGrid, 0, 0);
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(0.45, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(10,20,40,0.06)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }
  return { render, W, H };
}
