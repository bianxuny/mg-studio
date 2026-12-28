// 静态确认页：潜水员三姿态 / 局部放大 / 1:1 场景（无魔法阵，光柱 + 潜水员 + 双髻鲨 + HUD）
import { createDiver, drawDiver, diverPlace, makeChains, bodyPos, DIVER } from './diver.js';
import { createShark, drawShark, SHARK } from './shark.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { TAU, clamp, lerp, rgba } from '../../core/math.js';
import { PALETTE as P } from '../../core/palette.js';

const diver = createDiver(DIVER);
const shark = createShark(SHARK);

// ── 色卡
const sw = document.getElementById('sw');
for (const [k, v] of [['blue3', P.blue3], ['blue', P.blue], ['blue2', P.blue2], ['blueLight', P.blueLight], ['blueHi', P.blueHi], ['teal 脚蹼', P.teal], ['amber 潜水电脑', DIVER.amber]]) {
  sw.insertAdjacentHTML('beforeend', `<div><em style="background:${v}"></em>${k} ${v}</div>`);
}

const mkIso = (ox, oy, u) => (X, Y, Z) => [ox + (X - Z) * 0.866 * u, oy + ((X + Z) * 0.5 - Y) * u, X + Z];

// ── 手臂 / 姿态（yaw −0.3：鼻尖朝右、略朝镜头；pitch 0.32 上浮；roll −0.30 脸侧转向镜头）
const ARMS = {
  glide: { armL: { swing: -1.25, lift: -0.05, swing2: -1.30, lift2: 0.02 }, armR: { swing: -1.18, lift: -0.04, swing2: -1.24, lift2: 0.0 } },
  reach: { armL: { swing: 1.35, lift: 0.30, swing2: 1.10, lift2: 0.55 }, armR: { swing: 0.25, lift: -0.35, swing2: 0.60, lift2: -0.10 } },
  kick: { armL: { swing: 0.55, lift: 0.05, swing2: 0.35, lift2: -0.05 }, armR: { swing: 0.35, lift: -0.10, swing2: 0.60, lift2: 0.05 } },
};
const BASE = { yaw: -0.30, pitch: 0.32, roll: -0.30, headPitch: 0.70 };

// ① 三个姿态（放大）
const POSES = [
  ['sA', { ...BASE, ...ARMS.glide, kick: 0.4, kickAmp: 0.30 }],
  ['sB', { ...BASE, ...ARMS.reach, kick: 1.3, kickAmp: 0.36, roll: -0.36, pitch: 0.38 }],
  ['sC', { ...BASE, ...ARMS.kick, kick: 2.4, kickAmp: 0.48, kneeAmp: 0.42, finAmp: 0.34 }],
];
for (const [id, o] of POSES) {
  const c = document.getElementById(id), ctx = c.getContext('2d');
  const W = c.width, H = c.height;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  const u = 9.0;
  const iso = mkIso(W * 0.5, H * 0.52, u);
  const place = diverPlace(iso, { x: 0, z: 0, alt: 0, yaw: o.yaw, pitch: o.pitch, roll: o.roll });
  drawDiver(ctx, diver, { ...o, place, wave: 0.8 }, u);
}

// ② 局部放大（×2.6）：取目标点云的重心对准画布中心
const ZOOM = [
  ['zA', d => d.part === 'head'],                                  // 头（面镜 / 呼吸器）
  ['zB', d => d.part === 'body' && d.u > 0.11 && d.u < 0.40],      // 气瓶 / 躯干
  ['zC', d => d.part === 'fin'],                                   // 脚蹼
];
for (const [id, sel] of ZOOM) {
  const c = document.getElementById(id), ctx = c.getContext('2d');
  const W = c.width, H = c.height;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  const Z = 2.6, u = 9.0 * Z;
  const iso = mkIso(W * 0.5, H * 0.5, u);
  const pose = id === 'zA'
    ? { ...BASE, ...ARMS.glide, kick: 0.6, yaw: 0.25, roll: -0.75, pitch: 0.35, headPitch: 0.90 }
    : { ...BASE, ...ARMS.glide, kick: 0.6 };
  const place0 = diverPlace(iso, { x: 0, z: 0, alt: 0, yaw: pose.yaw, pitch: pose.pitch, roll: pose.roll });
  const chains = makeChains(pose, DIVER.TL, DIVER);
  let cx = 0, cy = 0, n = 0;
  for (const d of diver.dots) {
    if (!sel(d)) continue;
    const [ax, z, h] = bodyPos(d, pose, DIVER.TL, chains);
    const [sx, sy] = place0(ax, z, h);
    cx += sx; cy += sy; n++;
  }
  const px = cx / n, py = cy / n;
  const place = (ax, z, h) => { const [sx, sy, dd] = place0(ax, z, h); return [W * 0.5 + (sx - px), H * 0.5 + (sy - py), dd]; };
  drawDiver(ctx, diver, { ...pose, place, wave: 0.8 }, u);
}

// ── 光柱（同 32 的极光帘幕；这里只画静态一帧）
const C_MINT = '#3DDBD9', C_CYAN = '#33B1FF', C_BLUE = '#4589FF', C_VIOLET = '#8A3FFC', C_LAV = '#BE95FF';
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
const PIL_H = 900, T = 16;
const PIL_ENV = v => v < 0.12 ? 1 - 0.15 * (v / 0.12)
  : v < 0.5 ? 0.85 - 0.30 * (v - 0.12) / 0.38
  : v < 0.82 ? 0.55 - 0.27 * (v - 0.5) / 0.32
  : 0.28 * (1 - (v - 0.82) / 0.18);

function drawPillar(ctx, CX, CY, tt, hFrac, layer) {
  const topY = CY - hFrac * PIL_H;
  const a = (tt / T) * TAU;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, Math.max(0, topY), 9999, CY - Math.max(0, topY)); ctx.clip();
  const NS = 16;
  for (const rb of AURORA) {
    const g = ctx.createLinearGradient(0, CY, 0, CY - PIL_H);
    for (let j = 0; j <= NS; j++) {
      const v = j / NS;
      const flow = 0.60 + 0.40 * Math.sin(rb.kB * v - a * rb.cb + rb.pb);
      g.addColorStop(v, rgba(rb.col, rb.a * layer * PIL_ENV(v) * flow));
    }
    ctx.fillStyle = g;
    for (const [wm, fm] of [[1.0, 0.5], [0.55, 0.75], [0.25, 1.0]]) {
      const N = 26, xs = [], ws = [];
      for (let i = 0; i <= N; i++) {
        const v = i / N;
        const sway = Math.sin(rb.kY * v - a * rb.cyc + rb.ph);
        xs.push(CX + rb.x0 * (1 - 0.25 * v) + rb.sw * (0.25 + 0.75 * v) * sway);
        ws.push(rb.w * (0.70 + 0.55 * v) * wm);
      }
      ctx.beginPath();
      for (let i = 0; i <= N; i++) { const y = CY - (i / N) * PIL_H; i ? ctx.lineTo(xs[i] - ws[i] / 2, y) : ctx.moveTo(xs[i] - ws[i] / 2, y); }
      for (let i = N; i >= 0; i--) ctx.lineTo(xs[i] + ws[i] / 2, CY - (i / N) * PIL_H);
      ctx.closePath(); ctx.globalAlpha = fm; ctx.fill();
    }
  }
  if (layer > 0.5) {
    ctx.globalAlpha = 1;
    const cg = ctx.createLinearGradient(0, CY, 0, CY - PIL_H);
    cg.addColorStop(0, 'rgba(255,255,255,0.92)'); cg.addColorStop(0.45, 'rgba(255,255,255,0.55)'); cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cg;
    const cw = 9, xc = CX + 5 * Math.sin(a * 2 + 1.1), xt = CX + 10 * Math.sin(a * 2 + 1.1 + 3.4);
    ctx.beginPath(); ctx.moveTo(xc - cw / 2, CY); ctx.lineTo(xc + cw / 2, CY); ctx.lineTo(xt + cw * 0.3, CY - PIL_H); ctx.lineTo(xt - cw * 0.3, CY - PIL_H); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

// ── 双髻鲨绕柱姿态（同 32 的 sharkPose：弯进弯里 + 压坡）
function sharkPlaceAt(iso, { th, R, alt, lead = 0.34, bank = 0.24, climb = 0.22, bend = 0.37 }) {
  const Rf = R / bend;
  const r0x = Math.cos(th), r0z = Math.sin(th), t0x = -r0z, t0z = r0x;
  const cp = Math.cos(climb), sp = Math.sin(climb);
  const cyw = Math.cos(lead), syw = Math.sin(lead);
  const cb = Math.cos(bank), sb = Math.sin(bank);
  const place = (ax, z, h) => {
    const axp = ax * cp - h * sp, hp = ax * sp + h * cp;
    const hb = hp * cb - z * sb, zb = hp * sb + z * cb;
    const d = axp / Rf, rr = Rf - zb;
    const vr = -Rf + rr * Math.cos(d), vt = rr * Math.sin(d);
    const pr = vr * cyw - vt * syw, pt = vr * syw + vt * cyw;
    const X = R * r0x + pr * r0x + pt * t0x;
    const Z = R * r0z + pr * r0z + pt * t0z;
    return iso(X, alt + hb, Z);
  };
  const [sx, sy] = iso(R * r0x, alt, R * r0z);
  return { place, sx, sy };
}

// ③ 实际尺寸（1080×1244）
{
  const cv = document.getElementById('scene'), ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const { iso, u } = createIso(W, H, { originY: 0.70 });
  const k = u;
  const [CX, CY] = iso(0, 0, 0);
  const INK = '#33383E';
  const tt = 4.0;

  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  drawIsoGrid(ctx, iso, u, { extent: 82, step: 7, alpha: 0.8 });

  // 潜水员（绕柱，左前）
  const thD = 2.20, RD = 20, altD = 52;
  const dPose = {
    ...ARMS.reach, kick: 1.0, kickAmp: 0.38, kneeAmp: 0.34, finAmp: 0.28, headPitch: 0.56,
    x: Math.cos(thD) * RD, z: Math.sin(thD) * RD, alt: altD,
    yaw: thD + Math.PI / 2 + 0.30, pitch: 0.14, roll: -0.30, wave: 1.2,
  };
  dPose.place = diverPlace(iso, dPose);

  // 双髻鲨（绕柱，右后）
  const thS = -0.70, RS = 30, altS = 74;
  const sp = sharkPlaceAt(iso, { th: thS, R: RS, alt: altS, lead: 0.34, bank: 0.24, climb: 0.2 });
  const sharkPhase = 1.1;

  const dDepth = Math.cos(thD) + Math.sin(thD);
  const sDepth = Math.cos(thS) + Math.sin(thS);

  // 远侧先画
  if (sDepth < 0) drawShark(ctx, shark, { phase: sharkPhase, place: sp.place }, k);
  if (dDepth < 0) drawDiver(ctx, diver, dPose, k);

  drawPillar(ctx, CX, CY, tt, 1, 0.85);

  if (sDepth >= 0) drawShark(ctx, shark, { phase: sharkPhase, place: sp.place }, k);
  if (dDepth >= 0) drawDiver(ctx, diver, dPose, k);

  // HUD 标注（同 32）
  const MONO = (px, w = 500) => `${w} ${px}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
  const fs = Math.max(10, 1.75 * u);
  ctx.save();
  ctx.fillStyle = INK; ctx.strokeStyle = INK;
  ctx.font = MONO(fs); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.lineWidth = Math.max(0.5, 0.13 * u);
  const tag = (sx, sy, id) => {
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
  const [dsx, dsy] = iso(dPose.x, dPose.alt, dPose.z);
  tag(dsx, dsy, 'DIV-36');
  tag(sp.sx, sp.sy, 'SHK-36');
  ctx.globalAlpha = 0.72;
  ctx.fillText('TRACKING 02', 34 * u, H - 40 * u);
  ctx.fillText(`λ ${(SHARK.waves).toFixed(2)}L   f ${(8 / T).toFixed(2)}Hz`, 34 * u, H - 40 * u + fs * 1.6);
  ctx.restore();
  ctx.globalAlpha = 1;
}

window.previewReady = true;
