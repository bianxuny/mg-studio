// ════════════════════════════════════════════════════════════════
//  程序化贴图（全部用 seed 随机，确定性的）
//  · PCB 走线 / 丝印    · 拉丝金属    · 电池标签    · 屏蔽罩刻字
//  · 做旧四层：污渍（粗糙度） / 指纹 / 划痕 / 灰尘
// ════════════════════════════════════════════════════════════════
import { rng } from '../../core/math.js';

function cv(w, h = w) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return c;
}

// ── PCB：深绿阻焊 + 走线 + 过孔 + 焊盘 + 丝印
export function pcbTexture(size = 1024) {
  const c = cv(size), g = c.getContext('2d'), r = rng(4101);
  const bg = g.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#0d3d2c'); bg.addColorStop(0.5, '#0e4935'); bg.addColorStop(1, '#0a3224');
  g.fillStyle = bg; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(40,130,95,${0.03 + r() * 0.05})`;
    g.fillRect(r() * size, r() * size, 40 + r() * 180, 30 + r() * 160);
  }
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < 340; i++) {
    let x = r() * size, y = r() * size;
    const seg = 2 + Math.floor(r() * 4);
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < seg; s++) {
      if (r() < 0.5) x += (r() - 0.5) * 260; else y += (r() - 0.5) * 260;
      g.lineTo(x, y);
    }
    g.lineWidth = 1.5 + r() * 3.5;
    g.strokeStyle = `rgba(52,168,124,${0.10 + r() * 0.22})`; g.stroke();
    g.lineWidth = Math.max(0.8, g.lineWidth * 0.32);
    g.strokeStyle = `rgba(120,220,170,${0.08 + r() * 0.10})`; g.stroke();
  }
  for (let i = 0; i < 520; i++) {
    const x = r() * size, y = r() * size, rad = 2 + r() * 4;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fillStyle = '#c9a14a'; g.fill();
    g.beginPath(); g.arc(x, y, rad * 0.45, 0, Math.PI * 2); g.fillStyle = '#05130e'; g.fill();
  }
  for (let i = 0; i < 160; i++) {
    g.fillStyle = 'rgba(222,186,100,0.85)';
    g.fillRect(r() * size, r() * size, 4 + r() * 10, 3 + r() * 6);
  }
  g.fillStyle = 'rgba(232,240,236,0.72)';
  g.font = '600 15px "IBM Plex Mono", monospace';
  const marks = ['U1', 'U2', 'U3', 'U4', 'C12', 'C24', 'R7', 'R18', 'J1', 'TP4',
    'HAT2', 'ESP32-S3', 'ES8311', 'BMI270', 'AW8737', 'M5PM1', 'ANT', '5V', 'GND', '3V3'];
  for (let i = 0; i < 70; i++) {
    g.save(); g.translate(r() * size, r() * size); g.rotate(r() < 0.2 ? Math.PI / 2 : 0);
    g.fillText(marks[Math.floor(r() * marks.length)], 0, 0); g.restore();
  }
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.05})`;
    g.fillRect(r() * size, r() * size, 1.5, 1.5);
  }
  return c;
}

// ── 拉丝金属（灰度：给 roughnessMap）
export function brushedTexture(size = 512, seed = 77) {
  const c = cv(size), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = '#b8bcc2'; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    const y = r() * size;
    g.strokeStyle = `rgba(${r() < 0.5 ? '255,255,255' : '70,76,84'},${r() * 0.16})`;
    g.lineWidth = 0.6 + r() * 1.4;
    g.beginPath(); g.moveTo(r() * size * 0.3, y); g.lineTo(size * (0.5 + r() * 0.5), y + (r() - 0.5) * 2); g.stroke();
  }
  return c;
}

// ── 屏蔽罩刻字
export function shieldLabel(lines, w = 512, h = 512) {
  const c = cv(w, h), g = c.getContext('2d');
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(38,42,48,0.86)';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((ln, i) => {
    g.font = `${i === 0 ? 700 : 500} ${i === 0 ? 62 : 34}px "IBM Plex Mono", monospace`;
    g.fillText(ln, w / 2, h * (0.38 + i * 0.17));
  });
  return c;
}

// ── 电池标签
export function batteryTexture(lines = ['Li-Po 250mAh', '3.7V  0.925Wh'], w = 512, h = 384) {
  const c = cv(w, h), g = c.getContext('2d'), r = rng(31);
  const bg = g.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#8ea2bb'); bg.addColorStop(0.5, '#b9c8da'); bg.addColorStop(1, '#7e91aa');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1c2634'; g.font = '700 44px "IBM Plex Mono", monospace';
  g.fillText(lines[0], 30, 86);
  g.font = '500 26px "IBM Plex Mono", monospace';
  g.fillText(lines[1] || '', 30, 130);
  g.fillStyle = 'rgba(28,38,52,0.6)';
  for (let i = 0; i < 5; i++) g.fillRect(30, 176 + i * 26, 150 + r() * 240, 6);
  g.strokeStyle = 'rgba(28,38,52,0.7)'; g.lineWidth = 5; g.strokeRect(20, 20, w - 40, h - 40);
  return c;
}

// ── 做旧 ①：粗糙度图（污渍）
export function grimeRoughness(size = 512, seed = 909) {
  const c = cv(size), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = '#2e2e2e'; g.fillRect(0, 0, size, size);
  const edge = g.createRadialGradient(size / 2, size / 2, size * 0.28, size / 2, size / 2, size * 0.72);
  edge.addColorStop(0, 'rgba(255,255,255,0)'); edge.addColorStop(1, 'rgba(255,255,255,0.62)');
  g.fillStyle = edge; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 9; i++) {
    const x = r() * size, y = r() * size, rad = 30 + r() * 110;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(230,230,230,${0.18 + r() * 0.28})`); gr.addColorStop(1, 'rgba(230,230,230,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.05 + r() * 0.15})`; g.lineWidth = 0.6 + r();
    const x = r() * size, y = r() * size, a = r() * Math.PI, l = 10 + r() * 90;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  return c;
}

// ── 做旧 ②：指纹
export function fingerprintTexture(size = 512, seed = 55) {
  const c = cv(size), g = c.getContext('2d'), r = rng(seed);
  g.clearRect(0, 0, size, size);
  const prints = [{ x: size * 0.68, y: size * 0.74, rot: -0.5, s: 1.0 }, { x: size * 0.2, y: size * 0.24, rot: 0.9, s: 0.72 }];
  for (const pr of prints) {
    g.save(); g.translate(pr.x, pr.y); g.rotate(pr.rot); g.scale(pr.s, pr.s * 1.16);
    for (let ring = 0; ring < 22; ring++) {
      const rad = 6 + ring * 5.2;
      g.beginPath();
      for (let a = 0; a <= Math.PI * 2 + 0.05; a += 0.06) {
        const wob = Math.sin(a * 3 + ring * 0.7) * 2.4 + Math.sin(a * 7 + ring) * 1.1;
        const px = Math.cos(a) * (rad + wob), py = Math.sin(a) * (rad * 0.78 + wob * 0.6);
        a ? g.lineTo(px, py) : g.moveTo(px, py);
      }
      g.strokeStyle = `rgba(255,255,255,${0.10 + r() * 0.10})`; g.lineWidth = 1.4 + r() * 1.2; g.stroke();
    }
    for (let i = 0; i < 14; i++) {
      const a = r() * Math.PI * 2, rr = 10 + r() * 90;
      g.fillStyle = `rgba(0,0,0,${0.12 + r() * 0.15})`;
      g.beginPath(); g.ellipse(Math.cos(a) * rr, Math.sin(a) * rr * 0.8, 8 + r() * 16, 4 + r() * 8, a, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
  return c;
}

// ── 做旧 ③：划痕
export function scratchTexture(size = 512, seed = 123) {
  const c = cv(size), g = c.getContext('2d'), r = rng(seed);
  g.clearRect(0, 0, size, size);
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const x = r() * size, y = r() * size, a = r() * Math.PI * 2, l = 14 + r() * 120;
    const bend = (r() - 0.5) * 0.5;
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a + bend) * l * 0.5, y + Math.sin(a + bend) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.strokeStyle = `rgba(255,255,255,${0.16 + r() * 0.32})`; g.lineWidth = 0.5 + r() * 1.0; g.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const x = r() * size, y = r() * size, a = r() * Math.PI * 2, l = 30 + r() * 60;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.strokeStyle = `rgba(255,255,255,${0.42 + r() * 0.25})`; g.lineWidth = 1.3; g.stroke();
  }
  return c;
}

// ── 做旧 ④：灰尘颗粒
export function dustTexture(size = 512, seed = 777) {
  const c = cv(size), g = c.getContext('2d'), r = rng(seed);
  g.clearRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const x = r() * size, y = r() * size, rad = 0.4 + r() * r() * 2.2;
    const light = r() < 0.72;
    g.fillStyle = light ? `rgba(255,255,255,${0.2 + r() * 0.55})` : `rgba(40,46,54,${0.12 + r() * 0.3})`;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 10; i++) {
    const x = r() * size, y = r() * size, a = r() * Math.PI * 2, l = 8 + r() * 26;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.5) * l * 0.5, y + Math.sin(a + 0.5) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.strokeStyle = `rgba(255,255,255,${0.25 + r() * 0.25})`; g.lineWidth = 0.6; g.stroke();
  }
  return c;
}

// ── 滚花（金属帽的细棱）
export function knurlTexture(w = 256, h = 64) {
  const c = cv(w, h), g = c.getContext('2d');
  g.fillStyle = '#909090'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 64; i++) { g.fillStyle = i % 2 ? '#f2f2f2' : '#3a3a3a'; g.fillRect(i * 4, 0, 3, h); }
  return c;
}
