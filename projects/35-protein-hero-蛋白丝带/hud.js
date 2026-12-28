// 四角 HUD 数据面板（原页面 HeroDataBackground 模块 959915 的逐行移植）
// 当前版本只做蛋白质动画，scene.js 不再引入本文件；需要恢复背景 HUD 时 import { createHudLayer } from './hud.js'
import { clamp } from '../../core/math.js';
import CA from './assets/ca-1brs.json';

export const HUD = { w: 577.9, h: 435, dpr: 2, x: -23.9, y: -15.5, color: 'rgb(13,162,231)' };

// ── HUD 2D 面板（原页面 HeroDataBackground 的逐行移植）──────────────────
const smooth = v => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };

function drawCurve({ c, progress, time, spr }) {
  c.save();
  c.globalAlpha *= 0.45;
  c.fillText(spr ? '01 / SPR' : '03 / SEC-HPLC', 0, -16);
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 130); c.lineTo(280, 130); c.stroke();
  c.setLineDash([2, 7]);
  for (let t = 1; t < 4; t++) { c.beginPath(); c.moveTo(0, 32 * t); c.lineTo(280, 32 * t); c.stroke(); }
  c.setLineDash([]);
  c.restore();

  const y = ({ u, series }) => {
    if (!spr) return [[.24, .04, .17], [.54, .047, .78], [.79, .036, .12]].reduce((t, [r, a, n]) => t + n * Math.exp(-.5 * ((u - r) / a) ** 2), 0);
    const r = 1.8 ** series;
    return .88 * r / (r + 2.5) * (1 - Math.exp(-(3 + .9 * r) * Math.max(0, Math.min(u, .55) - .1))) * Math.exp(-1.8 * Math.max(0, u - .55));
  };
  for (let o = 0; o < (spr ? 5 : 1); o++) {
    c.beginPath();
    for (let r = 0; r <= Math.floor(180 * progress); r++) {
      const tt = r / 180, a = 125 - 125 * y({ u: tt, series: o });
      if (r === 0) c.moveTo(0, a); else c.lineTo(280 * tt, a);
    }
    c.stroke();
    const a = progress < 1 ? progress : (time / 9) % 1;
    c.beginPath(); c.arc(280 * a, 125 - 125 * y({ u: a, series: o }), 2.4, 0, 2 * Math.PI); c.fill();
  }
  c.save();
  c.globalAlpha *= 0.5;
  c.font = '9px monospace';
  c.fillText(spr ? 'RESPONSE / TIME' : 'A280 / RETENTION TIME', 0, 150);
  c.restore();
}

function drawWells({ c, progress, time }) {
  c.save();
  c.globalAlpha *= 0.5;
  c.fillText('02 / 96-WELL', 0, -16);
  c.restore();
  const a = c.globalAlpha;
  for (let n = 0; n < 8; n++) for (let i = 0; i < 12; i++) {
    const s = smooth((1.15 * progress - (12 * n + (n % 2 ? 11 - i : i)) / 96) / .15);
    const l = i === 0 ? .96 : i === 11 ? .06 : Math.exp(-(.42 * Math.abs(i - (2 + 2 * Math.floor(n / 2)))));
    const d = 10 + 23 * i, cc = 8 + 23 * n;
    c.globalAlpha = a * (.12 + .25 * s);
    c.beginPath(); c.arc(d, cc, 6.8, 0, 2 * Math.PI); c.stroke();
    c.globalAlpha = a * l * s;
    c.beginPath(); c.arc(d, cc, 2 + 3 * l, 0, 2 * Math.PI); c.fill();
    c.globalAlpha = .35 * a * Math.exp(-(((i - 1.1 * time) % 12 * 2) ** 2)) * s;
    c.beginPath(); c.arc(d, cc, 7, 0, 2 * Math.PI); c.stroke();
  }
  c.globalAlpha = a;
}

function drawMatrix({ c, progress, time, dist }) {
  c.save();
  c.globalAlpha *= 0.5;
  c.fillText('04 / Cα DISTANCE', 0, -16);
  c.restore();
  const a = c.globalAlpha, n = dist.length, s = 180 / n;
  for (let r = 0; r < n; r++) for (let l = 0; l < n; l++) {
    const d = smooth((1.2 * progress - (Math.max(r, l) + .12 * Math.min(r, l)) / ((n - 1) * 1.12)) * 5);
    c.globalAlpha = a * (.05 + .8 * Math.exp(-dist[r][l] / 13)) * d;
    c.fillRect(l * s, r * s, s - .65, s - .65);
  }
  c.globalAlpha = .12 * a * progress;
  const l = Math.floor((time / 11 % 1) * n) * s;
  c.fillRect(0, l, 180, s);
  c.fillRect(l, 0, s, 180);
  c.globalAlpha = a;
}

export function createHudLayer() {
  const { w, h, dpr, color } = HUD;
  const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
  const canvas = document.createElement('canvas');
  canvas.width = cw; canvas.height = ch;
  const c = canvas.getContext('2d');

  // 25 个 Cα 两两距离（Å）—— 04 面板的数据源（1BRS）
  const dist = CA.map(a => CA.map(b => Math.hypot(a.position[0] - b.position[0], a.position[1] - b.position[1], a.position[2] - b.position[2])));

  function draw(time) {
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, w, h);

    const c0 = .025 * w, u0 = .975 * w, f = Math.min(.7, w / 720);
    for (const p of [
      { x: u0 - 280 * f, y: .17 * h, scale: f, period: 13, draw: e => drawCurve({ ...e, spr: true }) },
      { x: c0, y: .2 * h, scale: f, period: 15, draw: drawWells },
      { x: u0 - 280 * f - .04 * w, y: .72 * h, scale: f, period: 16, draw: e => drawCurve({ ...e, spr: false }) },
      { x: c0 + .04 * w, y: .65 * h, scale: f, period: 14, draw: e => drawMatrix({ ...e, dist }) },
    ]) {
      const tt = time % p.period;
      const r = smooth(tt / 1.4) * (1 - smooth((tt - p.period + 3.5) / 2));
      if (r < .001) continue;
      c.save();
      c.translate(p.x, p.y);
      c.scale(p.scale, p.scale);
      c.strokeStyle = color; c.fillStyle = color; c.lineWidth = 1.3; c.font = '11px monospace';
      c.globalAlpha = .3 * r;
      p.draw({ c, progress: Math.min(1, tt / 3.5), time: tt });
      c.restore();
    }

    // 原页面的 CSS 遮罩：radial-gradient(ellipse at center, #000 40%, transparent 90%)
    // 默认 farthest-corner：rx = w/√2, ry = h/√2
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'destination-in';
    c.save();
    c.translate(cw / 2, ch / 2);
    c.scale(cw / Math.SQRT2, ch / Math.SQRT2);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0.40, 'rgba(0,0,0,1)');
    g.addColorStop(0.90, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
  }

  return { canvas, draw };
}

