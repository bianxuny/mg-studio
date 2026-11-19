// 精灵缓存：字形（0/1 等）与柔光，画一次缓存成小 canvas，之后 drawImage 复用（上千粒子也流畅）
import { rgba } from './math.js';

const cache = new Map();

export function glyph(ch, color, font = '700 54px "IBM Plex Mono", monospace') {
  const k = `g|${ch}|${color}|${font}`;
  if (!cache.has(k)) {
    const c = document.createElement('canvas'); c.width = 48; c.height = 64;
    const x = c.getContext('2d');
    x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = color; x.fillText(ch, 24, 34);
    cache.set(k, c);
  }
  return cache.get(k);
}

export function glow(color) {
  const k = `glow|${color}`;
  if (!cache.has(k)) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, rgba(color, 1)); g.addColorStop(0.25, rgba(color, 0.45)); g.addColorStop(1, rgba(color, 0));
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    cache.set(k, c);
  }
  return cache.get(k);
}

// 便捷绘制：中心对齐，s = 字高（像素）
export function drawGlyph(ctx, ch, col, x, y, s, a) {
  if (a <= 0.004 || s < 0.3) return;
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(glyph(ch, col), x - s * 0.375, y - s * 0.5, s * 0.75, s);
}
export function drawGlow(ctx, col, x, y, w, h, a) {
  if (a <= 0.004) return;
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(glow(col), x - w / 2, y - h / 2, w, h);
}
