// ════════════════════════════════════════════════════════════════
//  30 深潜小卡 · 四方案静态确认页（每张 1080×1350，只画静态帧）
//  ?scheme=1..4 可单独看某一方案；不带参数则四张都画。
// ════════════════════════════════════════════════════════════════
import { createIso } from '../../core/iso.js';
import { createRay, drawRay, CONFIG } from './ray.js';

const TAU = Math.PI * 2;
const MONO = (px, w = 500) => `${w} ${px}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const ICE = [116, 172, 255];
const PALE = [166, 200, 255];
const WHITE = [226, 236, 248];

// ── 基础绘制
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function txt(c, s, x, y, o = {}) {
  c.save();
  c.font = o.font || MONO(13, 500);
  c.fillStyle = o.color || rgba(WHITE, 0.9);
  c.textAlign = o.align || 'left';
  c.textBaseline = o.baseline || 'alphabetic';
  c.fillText(s, x, y);
  c.restore();
}
function dot(c, x, y, r, color) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = color; c.fill(); }
function ring(c, x, y, r, color, lw = 1) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.strokeStyle = color; c.lineWidth = lw; c.stroke(); }
function line(c, x0, y0, x1, y1, color, lw = 1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = color; c.lineWidth = lw; c.stroke(); }
function glow(c, x, y, r, col, a) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a));
  g.addColorStop(1, rgba(col, 0));
  c.save(); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.restore();
}
function deepBg(c, W = 1080, H = 1350) {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#050B15'); g.addColorStop(0.55, '#07101D'); g.addColorStop(1, '#0A1626');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
}
function cornerTicks(c, x, y, w, h, len, color) {
  c.save(); c.strokeStyle = color; c.lineWidth = 1.2; c.beginPath();
  c.moveTo(x, y + len); c.lineTo(x, y); c.lineTo(x + len, y);
  c.moveTo(x + w - len, y); c.lineTo(x + w, y); c.lineTo(x + w, y + len);
  c.moveTo(x + w, y + h - len); c.lineTo(x + w, y + h); c.lineTo(x + w - len, y + h);
  c.moveTo(x + len, y + h); c.lineTo(x, y + h); c.lineTo(x, y + h - len);
  c.stroke(); c.restore();
}
function clipRect(c, x, y, w, h, fn) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); fn(); c.restore(); }

// ── 点阵鳐鱼精灵（复用 ray.js）
const RAY = createRay(CONFIG);
function drawRaySprite(c, cx, cy, scale, { phase = 1.2, yaw = 0.9, amp = 0.75 } = {}) {
  const base = createIso(1, 190, { originX: 0.5, originY: 0.5 });
  const iso = (X, Y, Z) => {
    const [x, y, d] = base.iso(X, Y, Z);
    return [cx + (x - 0.5) * scale, cy + (y - 95) * scale, d];
  };
  const pose = { x: 0, z: 0, alt: 0, yaw, pitch: 0.12, roll: 0, amp, curl: 0, curlSide: -1, phase, breathe: 1 };
  c.save();
  drawRay(c, RAY, pose, scale, { enter: 1, dotSize: 1, pulse: 0 }, iso);
  c.restore();
}

// ════════════════════════════════════════════════════════════════
//  方案 1｜深海 UI 标本板
// ════════════════════════════════════════════════════════════════
const S1_COMP = ['ECHO TOGGLE', 'LIQUID SLIDER', 'PHOSPHOR BUTTON', 'PRESSURE PILL', 'TIDAL SCRUBBER', 'BUBBLE DIAL', 'MARINE-SNOW LOADER', 'DEPTH ODOMETER', 'RAY CURSOR'];
const S1_STATE = ['ON', '62%', 'PRESSED', '111 atm', 'TIDE 0.55', '42°', '07 / 12', '0012→0013', 'HOVER'];

function s1EchoToggle(c, mx, my) {
  rr(c, mx - 64, my - 25, 128, 50, 25); c.fillStyle = rgba(ICE, 0.10); c.fill(); c.strokeStyle = rgba(ICE, 0.34); c.lineWidth = 1.2; c.stroke();
  const kx = mx + 38;
  glow(c, kx, my, 56, ICE, 0.28);
  ring(c, kx, my, 30, rgba(140, 195, 255, 0.42), 1.2);
  ring(c, kx, my, 44, rgba(140, 195, 255, 0.22), 1.2);
  ring(c, kx, my, 58, rgba(140, 195, 255, 0.10), 1.2);
  dot(c, kx, my, 17, '#A9CCFF');
  dot(c, kx - 5, my - 5, 4, 'rgba(255,255,255,0.55)');
  // 沉下来的轨迹
  c.save(); c.setLineDash([4, 5]); line(c, mx - 38, my, kx - 26, my, rgba(166, 200, 255, 0.35), 1.2); c.restore();
  dot(c, mx - 38, my, 4, rgba(166, 200, 255, 0.4));
}
function s1LiquidSlider(c, mx, my) {
  const x0 = mx - 96, y0 = my - 18, w = 192, h = 36;
  rr(c, x0, y0, w, h, 18); c.fillStyle = rgba(ICE, 0.06); c.fill(); c.strokeStyle = rgba(ICE, 0.34); c.lineWidth = 1.2; c.stroke();
  clipRect(c, x0, y0, w, h, () => {
    const sy = y0 + h * (1 - 0.62);
    c.beginPath(); c.moveTo(x0, y0 + h); c.lineTo(x0, sy);
    for (let x = 0; x <= w; x += 4) c.lineTo(x0 + x, sy + Math.sin(x * 0.14 + 0.6) * 2.2);
    c.lineTo(x0 + w, y0 + h); c.closePath();
    c.fillStyle = rgba(ICE, 0.50); c.fill();
  });
  const tx = x0 + w * 0.62;
  c.fillStyle = 'rgba(234,242,252,0.95)'; rr(c, tx - 1.5, my - 25, 3, 50, 1.5); c.fill();
  glow(c, mx - 30, y0 + h * (1 - 0.62) - 6, 18, [200, 228, 255], 0.35);
  dot(c, mx - 30, y0 + h * (1 - 0.62) - 6, 5.5, 'rgba(220,238,255,0.92)');
}
function s1PhosphorButton(c, mx, my) {
  glow(c, mx, my, 150, ICE, 0.30);
  [0, 1, 2].forEach(k => {
    rr(c, mx - 72 - k * 16, my - 25 - k * 11, 144 + k * 32, 50 + k * 22, 10 + k * 8);
    c.strokeStyle = rgba([140, 195, 255], [0.34, 0.18, 0.08][k]); c.lineWidth = 1.2; c.stroke();
  });
  rr(c, mx - 72, my - 25, 144, 50, 10); c.fillStyle = rgba(ICE, 0.88); c.fill(); c.strokeStyle = 'rgba(210,232,255,0.9)'; c.lineWidth = 1.2; c.stroke();
  txt(c, 'PRESS', mx, my + 5, { font: MONO(14, 700), color: 'rgba(8,18,32,0.85)', align: 'center' });
}
function s1PressurePill(c, mx, my) {
  c.save(); c.setLineDash([5, 5]);
  rr(c, mx - 84, my - 31, 168, 62, 31); c.strokeStyle = rgba([140, 190, 255], 0.22); c.lineWidth = 1.2; c.stroke(); c.restore();
  rr(c, mx - 84, my - 20, 168, 40, 20); c.fillStyle = rgba(ICE, 0.16); c.fill(); c.strokeStyle = rgba([160, 205, 255], 0.65); c.lineWidth = 1.3; c.stroke();
  for (let i = -2; i <= 2; i++) line(c, mx + i * 30, my - 13, mx + i * 30, my + 13, rgba(PALE, 0.2), 1);
  c.fillStyle = rgba([190, 220, 255], 0.8);
  c.beginPath(); c.moveTo(mx - 7, my - 52); c.lineTo(mx + 7, my - 52); c.lineTo(mx, my - 42); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(mx - 7, my + 52); c.lineTo(mx + 7, my + 52); c.lineTo(mx, my + 42); c.closePath(); c.fill();
  txt(c, '111 atm', mx, my + 5, { font: MONO(13, 600), color: rgba(WHITE, 0.82), align: 'center' });
}
function s1TidalScrubber(c, mx, my) {
  const w = 204, base = my + 18;
  line(c, mx - w / 2, base, mx + w / 2, base, rgba(ICE, 0.22), 1);
  for (let i = -4; i <= 4; i++) line(c, mx + i * 25, base - 3, mx + i * 25, base + 3, rgba(PALE, 0.25), 1);
  const wave = x => {
    const d = x - (mx + 10);
    return my + 8 * Math.sin(x * 0.10 + 0.6) * Math.exp(-(d * d) / (2 * 70 * 70));
  };
  c.beginPath();
  for (let i = 0; i <= 100; i++) { const x = mx - w / 2 + (w * i) / 100; i ? c.lineTo(x, wave(x)) : c.moveTo(x, wave(x)); }
  c.strokeStyle = rgba([170, 212, 255], 0.85); c.lineWidth = 1.8; c.stroke();
  c.lineTo(mx + w / 2, base); c.lineTo(mx - w / 2, base); c.closePath(); c.fillStyle = rgba(ICE, 0.16); c.fill();
  const bx = mx + 18, by = wave(bx);
  glow(c, bx, by - 4, 22, [200, 228, 255], 0.3);
  dot(c, bx, by - 4, 6.5, '#EAF2FC'); ring(c, bx, by - 4, 12, rgba(PALE, 0.35), 1);
}
function s1BubbleDial(c, mx, my) {
  ring(c, mx, my, 58, rgba(ICE, 0.42), 1.4);
  ring(c, mx, my, 46, rgba(ICE, 0.14), 1);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU, major = i % 6 === 0;
    line(c, mx + Math.cos(a) * (major ? 48 : 52), my + Math.sin(a) * (major ? 48 : 52), mx + Math.cos(a) * 57, my + Math.sin(a) * 57, rgba(PALE, major ? 0.55 : 0.3), 1);
  }
  const ang = -1.0, gAng = -0.55;
  ring(c, mx + Math.cos(gAng) * 34, my + Math.sin(gAng) * 34, 9, rgba([190, 224, 255], 0.25), 1.2);
  c.beginPath(); c.arc(mx, my, 34, gAng, ang); c.strokeStyle = rgba(PALE, 0.35); c.lineWidth = 1; c.setLineDash([3, 4]); c.stroke(); c.setLineDash([]);
  glow(c, mx + Math.cos(ang) * 34, my + Math.sin(ang) * 34, 22, [190, 224, 255], 0.3);
  dot(c, mx + Math.cos(ang) * 34, my + Math.sin(ang) * 34, 9, 'rgba(190,224,255,0.95)');
  txt(c, '42°', mx, my + 5, { font: MONO(16, 600), color: rgba(PALE, 0.7), align: 'center' });
}
function s1SnowLoader(c, mx, my) {
  line(c, mx, my - 84, mx, my + 78, rgba(ICE, 0.15), 1);
  ring(c, mx, my + 62, 10, rgba([140, 190, 255], 0.4), 1.2);
  glow(c, mx, my + 34, 26, [200, 228, 255], 0.35);
  dot(c, mx, my + 34, 5.5, '#DCEBFF');
  for (let i = 1; i <= 8; i++) dot(c, mx, my + 34 - i * 15, Math.max(1, 4.2 * (1 - i / 10)), rgba([190, 224, 255], 0.45 * (1 - i / 9)));
  for (let i = -3; i <= 3; i++) line(c, mx - 5, my - 84 + i * 4, mx + 5, my - 84 + i * 4, rgba(PALE, 0.25), 1);
}
function s1Odometer(c, mx, my) {
  const cw = 40, ch = 56, gap = 6, x0 = mx - (4 * cw + 3 * gap) / 2, y0 = my - 28;
  const digits = ['0', '0', '1'];
  for (let i = 0; i < 4; i++) {
    const cx = x0 + i * (cw + gap);
    rr(c, cx, y0, cw, ch, 6); c.fillStyle = rgba(ICE, 0.05); c.fill(); c.strokeStyle = rgba(ICE, 0.22); c.lineWidth = 1; c.stroke();
    clipRect(c, cx + 2, y0 + 2, cw - 4, ch - 4, () => {
      if (i < 3) txt(c, digits[i], cx + cw / 2, y0 + 42, { font: MONO(34, 700), color: rgba(WHITE, 0.92), align: 'center' });
      else {
        txt(c, '3', cx + cw / 2, y0 + 42 - 40, { font: MONO(34, 700), color: rgba(WHITE, 0.28), align: 'center' });
        txt(c, '2', cx + cw / 2, y0 + 42, { font: MONO(34, 700), color: rgba(WHITE, 0.92), align: 'center' });
      }
    });
  }
  line(c, x0 - 8, y0 + 28, x0 - 2, y0 + 28, rgba(PALE, 0.5), 1);
  line(c, x0 + 4 * cw + 3 * gap + 2, y0 + 28, x0 + 4 * cw + 3 * gap + 8, y0 + 28, rgba(PALE, 0.5), 1);
  line(c, x0, y0 + 28, x0 + 4 * cw + 3 * gap, y0 + 28, rgba(PALE, 0.12), 1);
}
function s1RayCursor(c, mx, my) {
  // 光标轨迹（磷光尾）
  for (let i = 0; i < 10; i++) {
    const q = i / 9, x = mx - 96 + q * 62, y = my + 66 - q * 38;
    c.fillStyle = rgba(ICE, 0.30 * (1 - q));
    c.fillRect(x - 2, y - 2, 4, 4);
  }
  drawRaySprite(c, mx - 4, my - 10, 2.1, { phase: 1.3, yaw: 0.9 });
  ring(c, mx + 46, my + 44, 14, 'rgba(226,236,248,0.65)', 1.2);
  dot(c, mx + 46, my + 44, 2.2, 'rgba(226,236,248,0.85)');
}

function drawScheme1(c) {
  deepBg(c);
  txt(c, 'DEEP-SEA UI KIT', 64, 104, { font: MONO(24, 600), color: 'rgba(240,246,253,0.95)' });
  txt(c, 'SPECIMEN BOARD · 09 MICRO-COMPONENTS', 64, 132, { font: MONO(13, 500), color: rgba(PALE, 0.55) });
  txt(c, 'No. 030 / 16.0 s LOOP', 1016, 104, { font: MONO(13, 500), color: rgba(PALE, 0.5), align: 'right' });
  txt(c, 'PHOSPHOR DECAY · ECHO CONFIRM · BUOYANCY SPRING', 1016, 132, { font: MONO(13, 500), color: rgba(PALE, 0.38), align: 'right' });
  c.fillStyle = rgba([120, 169, 255], 0.22); c.fillRect(64, 154, 952, 1);

  const GX = 64, GY = 180, GW = 952, GH = 1080, GAP = 16;
  const cw = (GW - GAP * 2) / 3, ch = (GH - GAP * 2) / 3;
  for (let i = 0; i < 9; i++) {
    const x = GX + (i % 3) * (cw + GAP), y = GY + Math.floor(i / 3) * (ch + GAP);
    const lit = i === 2;
    rr(c, x, y, cw, ch, 10); c.fillStyle = lit ? rgba([120, 169, 255], 0.07) : rgba([120, 169, 255], 0.028); c.fill();
    rr(c, x + 0.5, y + 0.5, cw - 1, ch - 1, 10); c.strokeStyle = lit ? rgba([140, 190, 255], 0.55) : rgba([120, 169, 255], 0.15); c.lineWidth = 1; c.stroke();
    cornerTicks(c, x, y, cw, ch, 12, lit ? rgba([170, 210, 255], 0.75) : rgba([120, 169, 255], 0.35));
    txt(c, String(i + 1).padStart(2, '0'), x + 18, y + 32, { font: MONO(14, 600), color: lit ? rgba([190, 220, 255], 0.9) : rgba(PALE, 0.45) });
    txt(c, S1_STATE[i], x + cw - 18, y + 32, { font: MONO(13, 500), color: lit ? rgba(WHITE, 0.85) : rgba(PALE, 0.4), align: 'right' });
    txt(c, S1_COMP[i], x + 18, y + ch - 20, { font: MONO(13, 600), color: lit ? rgba(WHITE, 0.9) : rgba(PALE, 0.6) });
    const mx = x + cw / 2, my = y + ch / 2 - 8;
    [s1EchoToggle, s1LiquidSlider, s1PhosphorButton, s1PressurePill, s1TidalScrubber, s1BubbleDial, s1SnowLoader, s1Odometer, s1RayCursor][i](c, mx, my);
  }
  txt(c, '01—09 · SHARED 16 s CLOCK', 64, 1300, { font: MONO(13, 500), color: rgba(PALE, 0.42) });
  txt(c, 'DEEP-SEA UI · STATIC FRAME 01', 1016, 1300, { font: MONO(13, 500), color: rgba(PALE, 0.32), align: 'right' });
}

// ════════════════════════════════════════════════════════════════
//  方案 2｜组件即深海生物
// ════════════════════════════════════════════════════════════════
const S2_COMP = ['JELLY SLIDER', 'LANTERNFISH TOGGLE', 'DUMBO OCTOPUS BUTTON', 'TUBE WORM PROGRESS', 'GLASS SPONGE CHECKBOX', 'RADIO SUCKER'];
const S2_STATE = ['VALUE 62', 'ON', 'PRESS', '60%', 'CHECKED', 'SELECTED'];

function s2JellySlider(c, mx, my) {
  const top = my - 78, base = my - 18;
  const g = c.createLinearGradient(0, top, 0, base);
  g.addColorStop(0, rgba(ICE, 0.5)); g.addColorStop(1, rgba(ICE, 0.1));
  c.beginPath(); c.arc(mx, base, 76, Math.PI, TAU); c.closePath(); c.fillStyle = g; c.fill();
  c.strokeStyle = rgba([170, 210, 255], 0.8); c.lineWidth = 1.4; c.stroke();
  // 点阵
  for (let j = 0; j < 6; j++) for (let i = -7; i <= 7; i++) {
    const px = mx + i * 9, py = top + 10 + j * 10;
    if (Math.hypot(px - mx, py - base) < 68 && py < base - 4) { c.fillStyle = rgba([200, 228, 255], 0.28); c.fillRect(px - 1.2, py - 1.2, 2.4, 2.4); }
  }
  line(c, mx - 74, base, mx + 74, base, rgba([170, 210, 255], 0.55), 1.2);
  // 触手
  const lens = [52, 74, 90, 70, 48];
  for (let i = 0; i < 5; i++) {
    const x0 = mx - 48 + i * 24, len = lens[i], hi = i === 3;
    c.beginPath(); c.moveTo(x0, base + 2);
    for (let k = 0; k <= 10; k++) {
      const q = k / 10;
      c.lineTo(x0 + Math.sin(q * 5 + i * 1.3) * 6, base + 2 + q * len);
    }
    c.strokeStyle = hi ? rgba([200, 228, 255], 0.95) : rgba([150, 200, 255], 0.5); c.lineWidth = hi ? 2 : 1.4; c.stroke();
    if (hi) {
      const by = base + 2 + len * 0.62;
      glow(c, x0, by, 20, [200, 228, 255], 0.35);
      dot(c, x0, by, 6.5, '#EAF2FC'); ring(c, x0, by, 12, rgba(PALE, 0.4), 1);
    }
  }
}
function s2Lanternfish(c, mx, my) {
  c.save(); c.translate(mx - 14, my + 14); c.rotate(-0.12);
  c.beginPath(); c.ellipse(0, 0, 66, 34, 0, 0, TAU); c.fillStyle = rgba(ICE, 0.18); c.fill(); c.strokeStyle = rgba([150, 200, 255], 0.65); c.lineWidth = 1.4; c.stroke();
  c.beginPath(); c.moveTo(-62, 0); c.lineTo(-96, -22); c.lineTo(-96, 24); c.closePath(); c.fillStyle = rgba(ICE, 0.22); c.fill(); c.stroke();
  for (let j = -2; j <= 2; j++) for (let i = -5; i <= 5; i++) {
    const px = i * 11, py = j * 10;
    if ((px * px) / (56 * 56) + (py * py) / (26 * 26) < 1) { c.fillStyle = rgba([190, 224, 255], 0.22); c.fillRect(px - 1.2, py - 1.2, 2.4, 2.4); }
  }
  dot(c, 26, -6, 4.5, '#EAF2FC'); dot(c, 27, -6, 2, 'rgba(8,18,32,0.9)');
  c.restore();
  // 诱饵灯
  c.beginPath(); c.moveTo(mx + 30, my - 4); c.quadraticCurveTo(mx + 60, my - 30, mx + 78, my - 54);
  c.strokeStyle = rgba([150, 200, 255], 0.6); c.lineWidth = 1.6; c.stroke();
  glow(c, mx + 78, my - 54, 46, [200, 232, 255], 0.55);
  dot(c, mx + 78, my - 54, 8, '#D6EBFF'); ring(c, mx + 78, my - 54, 16, rgba([200, 232, 255], 0.4), 1.2);
}
function s2Dumbo(c, mx, my) {
  glow(c, mx, my + 10, 110, ICE, 0.18);
  ring(c, mx, my + 6, 74, rgba([140, 190, 255], 0.16), 1.2);
  ring(c, mx, my + 6, 92, rgba([140, 190, 255], 0.08), 1.2);
  // 耳鳍
  for (const s of [-1, 1]) {
    c.save(); c.translate(mx + s * 46, my - 40); c.rotate(s * 0.5);
    c.beginPath(); c.ellipse(0, 0, 22, 12, 0, 0, TAU); c.fillStyle = rgba(ICE, 0.32); c.fill(); c.strokeStyle = rgba([170, 210, 255], 0.7); c.lineWidth = 1.2; c.stroke(); c.restore();
  }
  // 头（被按下，略扁）
  c.beginPath(); c.ellipse(mx, my - 6, 48, 38, 0, 0, TAU); c.fillStyle = rgba(ICE, 0.26); c.fill(); c.strokeStyle = rgba([160, 205, 255], 0.75); c.lineWidth = 1.4; c.stroke();
  dot(c, mx - 16, my - 12, 4.5, '#EAF2FC'); dot(c, mx + 16, my - 12, 4.5, '#EAF2FC');
  dot(c, mx - 16, my - 12, 2, 'rgba(8,18,32,0.9)'); dot(c, mx + 16, my - 12, 2, 'rgba(8,18,32,0.9)');
  // 腕
  for (let i = 0; i < 6; i++) {
    const x0 = mx - 40 + i * 16;
    c.beginPath(); c.moveTo(x0, my + 28);
    c.quadraticCurveTo(x0 + (i - 2.5) * 10, my + 52, x0 + (i - 2.5) * 20, my + 70);
    c.strokeStyle = rgba([150, 200, 255], 0.6); c.lineWidth = 3; c.lineCap = 'round'; c.stroke();
  }
  c.lineCap = 'butt';
  c.fillStyle = rgba([190, 220, 255], 0.75);
  c.beginPath(); c.moveTo(mx - 7, my - 58); c.lineTo(mx + 7, my - 58); c.lineTo(mx, my - 48); c.closePath(); c.fill();
}
function s2TubeWorm(c, mx, my) {
  const n = 9, base = my + 44;
  for (let i = 0; i < n; i++) {
    const x = mx - 152 + i * 38, h = 60 + ((i * 37) % 40);
    rr(c, x - 9, base - h, 18, h, 6); c.fillStyle = rgba(ICE, 0.18); c.fill(); c.strokeStyle = rgba([150, 200, 255], 0.5); c.lineWidth = 1.1; c.stroke();
    const on = i < 5;
    for (let k = -2; k <= 2; k++) {
      const a = -Math.PI / 2 + k * 0.28, len = on ? 32 : 9;
      line(c, x, base - h, x + Math.cos(a) * len, base - h + Math.sin(a) * len, on ? rgba([200, 228, 255], 0.9) : rgba(PALE, 0.3), on ? 1.8 : 1.2);
    }
  }
  const bx = mx - 152, bw = 304, by = my + 74;
  c.fillStyle = rgba(ICE, 0.18); c.fillRect(bx, by, bw, 4);
  c.fillStyle = rgba(ICE, 0.9); c.fillRect(bx, by, bw * 0.6, 4);
  line(c, bx + bw * 0.6, by - 5, bx + bw * 0.6, by + 9, rgba(WHITE, 0.8), 1.2);
}
function s2GlassSponge(c, mx, my) {
  const s = 104, x0 = mx - s / 2, y0 = my - s / 2 - 4;
  rr(c, x0, y0, s, s, 12); c.fillStyle = rgba(ICE, 0.05); c.fill(); c.strokeStyle = rgba(ICE, 0.42); c.lineWidth = 1.3; c.stroke();
  // 格子
  const pts = [[-34, 2], [-10, 26], [38, -30]];
  const onLine = (px, py) => {
    for (let seg = 0; seg < 2; seg++) {
      const [ax, ay] = pts[seg], [bx, by] = pts[seg + 1];
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      const q = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2));
      if (Math.hypot(px - (ax + dx * q), py - (ay + dy * q)) < 7) return true;
    }
    return false;
  };
  for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) {
    const px = x0 + 10 + i * 10.5, py = y0 + 10 + j * 10.5, on = onLine(px - mx, py - my);
    c.fillStyle = on ? rgba([200, 230, 255], 0.95) : rgba([140, 190, 255], 0.25);
    const sz = on ? 3.2 : 1.8;
    c.fillRect(px - sz / 2, py - sz / 2, sz, sz);
  }
  c.beginPath(); c.moveTo(mx + pts[0][0], my + pts[0][1]); c.lineTo(mx + pts[1][0], my + pts[1][1]); c.lineTo(mx + pts[2][0], my + pts[2][1]);
  c.strokeStyle = rgba([220, 240, 255], 0.9); c.lineWidth = 3.5; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke();
  c.lineCap = 'butt'; c.lineJoin = 'miter';
}
function s2RadioSucker(c, mx, my) {
  const xs = [mx - 116, mx, mx + 116];
  line(c, xs[0], my - 4, xs[2], my - 4, rgba(ICE, 0.15), 1);
  xs.forEach((x, i) => {
    const on = i === 1;
    ring(c, x, my - 4, 26, on ? rgba([160, 205, 255], 0.9) : rgba(ICE, 0.32), on ? 1.6 : 1.2);
    ring(c, x, my - 4, 18, rgba(ICE, on ? 0.35 : 0.14), 1);
    if (on) {
      c.beginPath(); c.arc(x, my - 4, 24, 0, TAU); c.fillStyle = rgba(ICE, 0.3); c.fill();
      glow(c, x, my - 4, 52, ICE, 0.25);
      ring(c, x, my - 4, 36, rgba([140, 190, 255], 0.35), 1.2);
      ring(c, x, my - 4, 48, rgba([140, 190, 255], 0.16), 1.2);
      dot(c, x, my - 4, 8, '#EAF2FC');
    } else dot(c, x, my - 4, 3.5, rgba(PALE, 0.4));
  });
}

function drawScheme2(c) {
  deepBg(c);
  txt(c, 'UI AS CREATURES', 64, 104, { font: MONO(24, 600), color: 'rgba(240,246,253,0.95)' });
  txt(c, 'SPECIMEN SHEET · 06 CONTROLS', 64, 132, { font: MONO(13, 500), color: rgba(PALE, 0.55) });
  txt(c, 'No. 030 / 16.0 s LOOP', 1016, 104, { font: MONO(13, 500), color: rgba(PALE, 0.5), align: 'right' });
  txt(c, 'EVERY CONTROL IS A DEEP-SEA ANIMAL', 1016, 132, { font: MONO(13, 500), color: rgba(PALE, 0.38), align: 'right' });
  c.fillStyle = rgba([120, 169, 255], 0.22); c.fillRect(64, 154, 952, 1);

  const GX = 64, GY = 180, GW = 952, GH = 1080, GAP = 16;
  const cw = (GW - GAP) / 2, ch = (GH - GAP * 2) / 3;
  const fns = [s2JellySlider, s2Lanternfish, s2Dumbo, s2TubeWorm, s2GlassSponge, s2RadioSucker];
  for (let i = 0; i < 6; i++) {
    const x = GX + (i % 2) * (cw + GAP), y = GY + Math.floor(i / 2) * (ch + GAP);
    const lit = i === 1;
    rr(c, x, y, cw, ch, 10); c.fillStyle = lit ? rgba([120, 169, 255], 0.06) : rgba([120, 169, 255], 0.028); c.fill();
    rr(c, x + 0.5, y + 0.5, cw - 1, ch - 1, 10); c.strokeStyle = lit ? rgba([140, 190, 255], 0.5) : rgba([120, 169, 255], 0.15); c.lineWidth = 1; c.stroke();
    cornerTicks(c, x, y, cw, ch, 12, lit ? rgba([170, 210, 255], 0.7) : rgba([120, 169, 255], 0.35));
    txt(c, String(i + 1).padStart(2, '0'), x + 18, y + 32, { font: MONO(14, 600), color: rgba(PALE, 0.45) });
    txt(c, S2_STATE[i], x + cw - 18, y + 32, { font: MONO(13, 500), color: rgba(PALE, 0.42), align: 'right' });
    txt(c, S2_COMP[i], x + 18, y + ch - 20, { font: MONO(13, 600), color: rgba(PALE, 0.62) });
    fns[i](c, x + cw / 2, y + ch / 2 - 6);
  }
  txt(c, '01—06 · SHARED 16 s CLOCK', 64, 1300, { font: MONO(13, 500), color: rgba(PALE, 0.42) });
  txt(c, 'DEEP-SEA UI · STATIC FRAME 02', 1016, 1300, { font: MONO(13, 500), color: rgba(PALE, 0.32), align: 'right' });
}

// ════════════════════════════════════════════════════════════════
//  方案 3｜一次下潜的全部反应
// ════════════════════════════════════════════════════════════════
function drawScheme3(c) {
  deepBg(c);
  const X = 64, Y = 120, W = 952, H = 1110, R = 24;
  // 卡片
  c.save(); c.filter = 'blur(38px)'; c.fillStyle = 'rgba(0,0,0,0.55)'; rr(c, X + 6, Y + 18, W, H, R); c.fill(); c.restore();
  rr(c, X, Y, W, H, R); c.save(); c.clip();
  const cg = c.createLinearGradient(0, Y, 0, Y + H);
  cg.addColorStop(0, 'rgba(14,26,44,0.86)'); cg.addColorStop(0.55, 'rgba(8,16,29,0.84)'); cg.addColorStop(1, 'rgba(6,13,24,0.88)');
  c.fillStyle = cg; c.fillRect(X, Y, W, H);
  c.fillStyle = rgba([120, 169, 255], 0.075); c.fillRect(X, Y, W, 56);
  c.fillStyle = rgba([120, 169, 255], 0.18); c.fillRect(X, Y + 56, W, 1);
  c.restore();
  const sg = c.createLinearGradient(0, Y, 0, Y + H);
  sg.addColorStop(0, 'rgba(160,196,244,0.42)'); sg.addColorStop(0.25, 'rgba(120,169,255,0.20)'); sg.addColorStop(1, 'rgba(90,130,190,0.12)');
  rr(c, X + 0.7, Y + 0.7, W - 1.4, H - 1.4, R); c.strokeStyle = sg; c.lineWidth = 1.4; c.stroke();

  txt(c, '✓  DIVE 04 · ONE DESCENT', X + 32, Y + 36, { font: MONO(19, 600), color: rgba(WHITE, 0.94) });
  txt(c, '16.0 s LOOP', X + W - 28, Y + 35, { font: MONO(15, 500), color: rgba(PALE, 0.45), align: 'right' });

  // 大深度滚轮
  const ox = X + 40, oy = Y + 190;
  txt(c, 'DEPTH', ox, Y + 96, { font: MONO(14, 600), color: rgba(PALE, 0.55) });
  const dw = 62, dh = 104;
  ['0', '6', '6'].forEach((d, i) => {
    const cx = ox + i * (dw + 8);
    rr(c, cx, oy - 78, dw, dh, 8); c.fillStyle = rgba(ICE, 0.05); c.fill(); c.strokeStyle = rgba(ICE, 0.2); c.lineWidth = 1; c.stroke();
    txt(c, d, cx + dw / 2, oy + 6, { font: MONO(66, 700), color: rgba(WHITE, 0.94), align: 'center' });
  });
  {
    const cx = ox + 3 * (dw + 8);
    rr(c, cx, oy - 78, dw, dh, 8); c.fillStyle = rgba(ICE, 0.05); c.fill(); c.strokeStyle = rgba(ICE, 0.2); c.lineWidth = 1; c.stroke();
    clipRect(c, cx + 2, oy - 76, dw - 4, dh - 4, () => {
      txt(c, '3', cx + dw / 2, oy + 6 - 74, { font: MONO(66, 700), color: rgba(WHITE, 0.22), align: 'center' });
      txt(c, '2', cx + dw / 2, oy + 6, { font: MONO(66, 700), color: rgba(WHITE, 0.94), align: 'center' });
    });
    txt(c, 'm', cx + dw + 12, oy + 6, { font: MONO(26, 500), color: rgba(PALE, 0.6) });
  }
  // 压力胶囊
  {
    const px = X + 640, py = Y + 150;
    txt(c, 'PRESSURE PILL', px - 90, Y + 96, { font: MONO(14, 600), color: rgba(PALE, 0.55) });
    c.save(); c.setLineDash([5, 5]); rr(c, px - 90, py - 42, 180, 72, 36); c.strokeStyle = rgba([140, 190, 255], 0.22); c.lineWidth = 1.2; c.stroke(); c.restore();
    rr(c, px - 90, py - 24, 180, 46, 23); c.fillStyle = rgba(ICE, 0.16); c.fill(); c.strokeStyle = rgba([160, 205, 255], 0.65); c.lineWidth = 1.3; c.stroke();
    for (let i = -2; i <= 2; i++) line(c, px + i * 32, py - 15, px + i * 32, py + 13, rgba(PALE, 0.2), 1);
    txt(c, '111 atm', px, py + 5, { font: MONO(14, 600), color: rgba(WHITE, 0.82), align: 'center' });
  }
  // 海雪等待
  s1SnowLoader(c, X + 880, Y + 330);

  // 深度曲线
  {
    const cx0 = X + 48, cy0 = Y + 290, cw = 840, ch = 280;
    txt(c, 'DEPTH / TIME', cx0, cy0 - 18, { font: MONO(14, 600), color: rgba(PALE, 0.55) });
    line(c, cx0, cy0 + ch, cx0 + cw, cy0 + ch, rgba(ICE, 0.25), 1);
    line(c, cx0, cy0, cx0, cy0 + ch, rgba(ICE, 0.25), 1);
    for (const m of [50, 350, 650, 950, 1100]) {
      const yy = cy0 + (m / 1200) * ch;
      c.save(); c.setLineDash([3, 5]); line(c, cx0, yy, cx0 + cw, yy, rgba(PALE, 0.16), 1); c.restore();
      txt(c, `${String(m).padStart(4, '0')} m`, cx0 + cw, yy - 5, { font: MONO(11, 500), color: rgba(PALE, 0.4), align: 'right' });
    }
    const dep = x => {
      // 与 feed.js 同形：慢 → 快 → 慢
      const q = x;
      const s = q < 0.08 ? 0 : q < 0.22 ? (q - 0.08) / 0.14 : q < 0.80 ? 1 : 1 - (q - 0.80) / 0.20;
      return Math.min(1, Math.max(0, s));
    };
    // 用积分近似（直接画 S 曲线）
    const curveY = q => {
      const v = 0.30 + 2.30 * dep(q);
      return v;
    };
    const NS = 200, SPT = [0];
    for (let i = 1; i <= NS; i++) SPT[i] = SPT[i - 1] + curveY((i - 0.5) / NS);
    const tot = SPT[NS];
    const pt = q => {
      const x = q * NS, i = Math.min(NS - 1, Math.floor(x)), f = x - i;
      const acc = SPT[i] + (SPT[i + 1] - SPT[i]) * f;
      return [cx0 + q * cw, cy0 + (acc / tot) * ch];
    };
    c.beginPath();
    for (let i = 0; i <= NS; i++) { const [x, y] = pt(i / NS); i ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.strokeStyle = rgba(ICE, 0.8); c.lineWidth = 2; c.stroke();
    // 游标鱼
    const q = 9 / 16;
    const [rx, ry] = pt(q);
    for (let i = 0; i < 14; i++) {
      const [tx, ty] = pt(q - 0.006 - i * 0.004);
      c.fillStyle = rgba(ICE, 0.4 * (1 - i / 14)); c.fillRect(tx - 1.5, ty - 1.5, 3, 3);
    }
    glow(c, rx, ry, 70, ICE, 0.25);
    drawRaySprite(c, rx, ry - 4, 1.5, { phase: 1.1, yaw: 0.8 });
    txt(c, '0662 m @ 9.0 s', rx + 26, ry - 30, { font: MONO(12, 600), color: rgba(WHITE, 0.75) });
  }

  // 底部三件：回声开关 / 液位滑块 / 气泡旋钮
  {
    const wy = Y + 680;
    txt(c, 'ECHO TOGGLE', X + 48, wy - 74, { font: MONO(13, 600), color: rgba(PALE, 0.55) });
    s1EchoToggle(c, X + 150, wy);
    txt(c, 'LIQUID SLIDER', X + 330, wy - 74, { font: MONO(13, 600), color: rgba(PALE, 0.55) });
    s1LiquidSlider(c, X + 500, wy);
    txt(c, 'BUBBLE DIAL', X + 760, wy - 74, { font: MONO(13, 600), color: rgba(PALE, 0.55) });
    s1BubbleDial(c, X + 840, wy);
  }
  // 潮汐滑轨（通栏）
  {
    const wy = Y + 920;
    txt(c, 'TIDAL SCRUBBER', X + 48, wy - 76, { font: MONO(13, 600), color: rgba(PALE, 0.55) });
    const x0 = X + 60, x1 = X + 892, base = wy + 30;
    line(c, x0, base, x1, base, rgba(ICE, 0.22), 1);
    const wave = x => {
      const mid = (x0 + x1) / 2, d = x - (mid + 120);
      return wy + 18 * Math.sin(x * 0.035 + 0.5) * Math.exp(-(d * d) / (2 * 220 * 220));
    };
    c.beginPath();
    for (let i = 0; i <= 200; i++) { const x = x0 + ((x1 - x0) * i) / 200; i ? c.lineTo(x, wave(x)) : c.moveTo(x, wave(x)); }
    c.strokeStyle = rgba([170, 212, 255], 0.85); c.lineWidth = 2; c.stroke();
    c.lineTo(x1, base); c.lineTo(x0, base); c.closePath(); c.fillStyle = rgba(ICE, 0.14); c.fill();
    const bx = x0 + (x1 - x0) * 0.55, by = wave(bx);
    glow(c, bx, by - 5, 26, [200, 228, 255], 0.35);
    dot(c, bx, by - 5, 7, '#EAF2FC'); ring(c, bx, by - 5, 13, rgba(PALE, 0.4), 1);
  }
  txt(c, 'SHARED CLOCK · ONE EVENT → MANY MICRO-REACTIONS', X + 32, Y + H - 24, { font: MONO(13, 500), color: rgba(PALE, 0.38) });
  txt(c, 'DEEP-SEA UI · STATIC FRAME 03', X + W - 28, Y + H - 24, { font: MONO(13, 500), color: rgba(PALE, 0.3), align: 'right' });
}

// ════════════════════════════════════════════════════════════════
//  方案 4｜浮游读数
// ════════════════════════════════════════════════════════════════
function drawScheme4(c) {
  deepBg(c);
  txt(c, 'PLANKTON READOUTS', 64, 100, { font: MONO(20, 600), color: 'rgba(240,246,253,0.9)' });
  txt(c, '06 LIVE SPECKS · NO PANELS', 64, 128, { font: MONO(13, 500), color: rgba(PALE, 0.45) });
  txt(c, '16.0 s LOOP', 1016, 100, { font: MONO(13, 500), color: rgba(PALE, 0.35), align: 'right' });
  const lbl = (s, x, y) => txt(c, s, x, y, { font: MONO(12, 500), color: rgba(PALE, 0.42), align: 'center' });

  // 1 呼吸点
  glow(c, 250, 330, 90, ICE, 0.18);
  ring(c, 250, 330, 20, rgba([140, 195, 255], 0.34), 1.2);
  ring(c, 250, 330, 36, rgba([140, 195, 255], 0.16), 1.2);
  ring(c, 250, 330, 54, rgba([140, 195, 255], 0.07), 1.2);
  dot(c, 250, 330, 5.5, '#CFE6FF'); lbl('PULSE 0.4 Hz', 250, 420);

  // 2 回声环
  glow(c, 790, 290, 80, ICE, 0.2);
  ring(c, 790, 290, 16, rgba([150, 200, 255], 0.6), 1.2);
  ring(c, 790, 290, 32, rgba([150, 200, 255], 0.3), 1.2);
  ring(c, 790, 290, 50, rgba([150, 200, 255], 0.12), 1.2);
  dot(c, 790, 290, 4.5, '#EAF2FC'); lbl('ECHO', 790, 380);

  // 3 自己画的线
  {
    c.beginPath(); c.moveTo(140, 760); c.bezierCurveTo(240, 640, 360, 720, 470, 630);
    c.strokeStyle = rgba([170, 212, 255], 0.8); c.lineWidth = 1.8; c.stroke();
    for (let i = 0; i < 12; i++) {
      const q = i / 11, x = 140 + q * 330, y = 760 - q * 110 + Math.sin(q * 5) * 18;
      c.fillStyle = rgba(ICE, 0.28 * (1 - q)); c.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
    glow(c, 470, 630, 34, [200, 228, 255], 0.45);
    dot(c, 470, 630, 5, '#EAF2FC'); lbl('TRACE', 305, 820);
  }

  // 4 打嗝的数字
  {
    const x = 800, y = 720;
    clipRect(c, x - 70, y - 70, 140, 130, () => {
      txt(c, '6', x, y + 12, { font: MONO(84, 700), color: rgba(WHITE, 0.16), align: 'center' });
      txt(c, '8', x, y - 30, { font: MONO(84, 700), color: rgba(WHITE, 0.18), align: 'center' });
      txt(c, '7', x, y + 2, { font: MONO(84, 700), color: rgba(WHITE, 0.92), align: 'center' });
    });
    line(c, x - 44, y + 14, x + 44, y + 14, rgba(ICE, 0.4), 1);
    lbl('ODOMETER', x, y + 66);
  }

  // 5 小气泡旋钮
  {
    const x = 430, y = 1060;
    ring(c, x, y, 44, rgba(ICE, 0.36), 1.3);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU, m = i % 4 === 0;
      line(c, x + Math.cos(a) * (m ? 38 : 40), y + Math.sin(a) * (m ? 38 : 40), x + Math.cos(a) * 44, y + Math.sin(a) * 44, rgba(PALE, m ? 0.5 : 0.28), 1);
    }
    const a = -0.9;
    glow(c, x + Math.cos(a) * 27, y + Math.sin(a) * 27, 20, [190, 224, 255], 0.35);
    dot(c, x + Math.cos(a) * 27, y + Math.sin(a) * 27, 7, 'rgba(190,224,255,0.95)');
    lbl('BUBBLE DIAL', x, y + 84);
  }

  // 6 沉降的雪
  {
    const x = 800, y0 = 960;
    line(c, x, y0, x, y0 + 150, rgba(ICE, 0.14), 1);
    for (let i = 1; i <= 8; i++) dot(c, x, y0 + 110 - i * 14, Math.max(1, 4 * (1 - i / 10)), rgba([190, 224, 255], 0.45 * (1 - i / 9)));
    glow(c, x, y0 + 110, 24, [200, 228, 255], 0.35);
    dot(c, x, y0 + 110, 5.5, '#DCEBFF'); ring(c, x, y0 + 132, 9, rgba([140, 190, 255], 0.4), 1.2);
    lbl('SNOW', x, y0 + 170);
  }
  txt(c, 'DEEP-SEA UI · STATIC FRAME 04', 1016, 1300, { font: MONO(13, 500), color: rgba(PALE, 0.3), align: 'right' });
  txt(c, '06 LIVE SPECKS · SHARED 16 s CLOCK', 64, 1300, { font: MONO(13, 500), color: rgba(PALE, 0.42) });
}

// ── 入口
const drawers = { s1: drawScheme1, s2: drawScheme2, s3: drawScheme3, s4: drawScheme4 };
await document.fonts.ready;
const q = new URLSearchParams(location.search);
const only = q.get('scheme');
for (const [id, fn] of Object.entries(drawers)) {
  if (only && id !== `s${only}`) continue;
  const cv = document.getElementById(id);
  if (cv) fn(cv.getContext('2d'));
}
window.previewReady = true;
