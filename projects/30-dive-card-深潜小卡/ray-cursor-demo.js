// ════════════════════════════════════════════════════════════════
//  Ray Cursor 交互演示页（1080×1350）
//    · 移动鼠标：鳐鱼游过去（鼻尖 = 指针热点），尾尖洒磷光
//    · 悬停格子：靠目标一侧的翼卷起来，格子描边变亮
//    · 点击：脉冲沿鳍条扫过 + 落点回声环 + 格子磷光余辉
//  ?paused=1 时不跑 rAF，用 window.__cursorDemo.step(秒) 逐帧推进（截图用）
// ════════════════════════════════════════════════════════════════
import { createRayCursor } from './ray-cursor.js';
import { clamp, TAU } from '../../core/math.js';

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const params = new URLSearchParams(location.search);
const paused = params.has('paused');

const MONO = (px, w = 500) => `${w} ${px}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const ICE = [116, 172, 255], PALE = [166, 200, 255], WHITE = [226, 236, 248];

function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function txt(s, x, y, { font = MONO(13, 500), color = rgba(WHITE, 0.9), align = 'left' } = {}) {
  ctx.save(); ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.fillText(s, x, y); ctx.restore();
}

const TARGETS = [
  { id: '01', name: 'ECHO TOGGLE', x: 88, y: 560, w: 280, h: 260, flash: null },
  { id: '02', name: 'LIQUID SLIDER', x: 400, y: 560, w: 280, h: 260, flash: null },
  { id: '03', name: 'PHOSPHOR BUTTON', x: 712, y: 560, w: 280, h: 260, flash: null },
];

const cursor = createRayCursor({ ku: 1.7 });
cursor.setTargets(TARGETS);
cursor.setPointer(540, 760);

let time = 0;
function step(dt) {
  time += dt;
  cursor.update(dt);
  for (const tg of TARGETS) if (tg.flash !== null) tg.flash += dt;
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

  // 底色
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#050B15'); bg.addColorStop(0.55, '#07101D'); bg.addColorStop(1, '#0A1626');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  // 标题
  txt('RAY CURSOR', 88, 132, { font: MONO(26, 600), color: 'rgba(240,246,253,0.95)' });
  txt('POINTER · HOVER · PRESS', 88, 162, { font: MONO(13, 500), color: rgba(PALE, 0.55) });
  txt('09 / DEEP-SEA UI KIT', 992, 132, { font: MONO(13, 500), color: rgba(PALE, 0.45), align: 'right' });
  ctx.fillStyle = rgba([120, 169, 255], 0.22); ctx.fillRect(88, 186, 904, 1);

  // 三格组件
  const hover = cursor.hover;
  for (const tg of TARGETS) {
    const on = hover === tg;
    const fl = tg.flash !== null ? Math.exp(-tg.flash * 1.1) : 0;
    if (fl > 0.01) {
      const g = ctx.createRadialGradient(tg.x + tg.w / 2, tg.y + tg.h / 2, 0, tg.x + tg.w / 2, tg.y + tg.h / 2, 240);
      g.addColorStop(0, rgba(ICE, 0.20 * fl)); g.addColorStop(1, rgba(ICE, 0));
      ctx.fillStyle = g; ctx.fillRect(tg.x - 80, tg.y - 80, tg.w + 160, tg.h + 160);
    }
    rr(ctx, tg.x, tg.y, tg.w, tg.h, 10);
    ctx.fillStyle = rgba(ICE, on ? 0.09 : 0.03); ctx.fill();
    rr(ctx, tg.x + 0.5, tg.y + 0.5, tg.w - 1, tg.h - 1, 10);
    ctx.strokeStyle = rgba([140, 190, 255], on ? 0.7 : 0.16 + 0.5 * fl); ctx.lineWidth = 1; ctx.stroke();

    txt(tg.id, tg.x + 18, tg.y + 32, { font: MONO(14, 600), color: rgba(PALE, on ? 0.9 : 0.45) });
    txt(on ? 'HOVER' : tg.flash !== null && fl > 0.05 ? 'PING' : '—', tg.x + tg.w - 18, tg.y + 32, { font: MONO(13, 500), color: rgba(PALE, on ? 0.75 : 0.35), align: 'right' });
    txt(tg.name, tg.x + 18, tg.y + tg.h - 20, { font: MONO(13, 600), color: rgba(WHITE, on ? 0.9 : 0.55) });

    // 格子中央的小占位标记（悬停/点击时亮）
    ctx.beginPath(); ctx.arc(tg.x + tg.w / 2, tg.y + tg.h / 2 - 10, 6, 0, TAU);
    ctx.fillStyle = rgba(ICE, on ? 0.85 : 0.25 + 0.6 * fl); ctx.fill();
    if (fl > 0.02) { ctx.beginPath(); ctx.arc(tg.x + tg.w / 2, tg.y + tg.h / 2 - 10, 14 + (1 - fl) * 26, 0, TAU); ctx.strokeStyle = rgba([150, 200, 255], 0.5 * fl); ctx.lineWidth = 1.4; ctx.stroke(); }
  }

  cursor.draw(ctx);

  txt('MOVE · HOVER · PRESS', 88, 1290, { font: MONO(13, 500), color: rgba(PALE, 0.4) });
  txt('RAY CURSOR · 16.0 s LOOP READY', 992, 1290, { font: MONO(13, 500), color: rgba(PALE, 0.3), align: 'right' });
}

// ── 鼠标交互
function toCanvas(e) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}
canvas.addEventListener('pointermove', e => { const p = toCanvas(e); cursor.setPointer(p.x, p.y); });
canvas.addEventListener('pointerdown', e => {
  const p = toCanvas(e); cursor.setPointer(p.x, p.y);
  const hit = cursor.press();
  if (hit) hit.flash = 0;
});

// ── 循环 / 确定性步进
if (!paused) {
  let last = performance.now();
  const loop = now => { const dt = (now - last) / 1000; last = now; step(Math.min(dt, 1 / 20)); render(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
window.__cursorDemo = {
  setPointer(x, y) { cursor.setPointer(x, y); },
  press() { const hit = cursor.press(); if (hit) hit.flash = 0; },
  step(sec) { const dt = 1 / 60, n = Math.max(1, Math.round(sec / dt)); for (let i = 0; i < n; i++) step(dt); render(); },
  render,
  state() { return { hover: cursor.hover?.id ?? null, pulse: cursor.pulse, heading: cursor.heading, pos: cursor.position }; },
};
render();
window.cursorDemoReady = true;
