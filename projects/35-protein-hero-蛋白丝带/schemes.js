// ════════════════════════════════════════════════════════════════
//  35 蛋白结构小卡 · 三方案静态确认（每张 1080×1350）
//  气质：Cursor 式 popover（大圆角 / 分段 / 右对齐控件）× 深色科研
//  刻意避开：30 遥测日志 / LIVE / DEPTH 进度条
// ════════════════════════════════════════════════════════════════

const W = 1080, H = 1350;
const MONO = (px, w = 500) => `${w} ${px}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
const ACCENT = [13, 162, 231];       // proteinbase 原色
const WHITE = [236, 240, 248];
const MUTED = [160, 170, 190];
const CARD = '#1A1D27';
const TRACK = '#2A2E3A';
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

function rr(c, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rad, y);
  c.arcTo(x + w, y, x + w, y + h, rad);
  c.arcTo(x + w, y + h, x, y + h, rad);
  c.arcTo(x, y + h, x, y, rad);
  c.arcTo(x, y, x + w, y, rad);
  c.closePath();
}

function txt(c, s, x, y, o = {}) {
  c.save();
  c.font = o.font || MONO(15, 500);
  c.fillStyle = o.color || rgba(WHITE, 0.94);
  c.textAlign = o.align || 'left';
  c.textBaseline = o.baseline || 'alphabetic';
  if (o.alpha != null) c.globalAlpha = o.alpha;
  c.fillText(s, x, y);
  c.restore();
}

function deepBg(c) {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0C0E14');
  g.addColorStop(0.55, '#10131A');
  g.addColorStop(1, '#12151E');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}

function cardShadow(c, x, y, w, h, r) {
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.48)';
  c.shadowBlur = 44;
  c.shadowOffsetY = 18;
  rr(c, x, y, w, h, r);
  c.fillStyle = CARD;
  c.fill();
  c.restore();
  // 细描边
  rr(c, x, y, w, h, r);
  c.strokeStyle = 'rgba(255,255,255,0.08)';
  c.lineWidth = 1.2;
  c.stroke();
}

function divider(c, x, y, w) {
  c.save();
  c.strokeStyle = 'rgba(255,255,255,0.06)';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + w, y);
  c.stroke();
  c.restore();
}

function iconBox(c, x, y, kind) {
  const s = 28;
  rr(c, x, y, s, s, 8);
  c.fillStyle = 'rgba(255,255,255,0.05)';
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.10)';
  c.lineWidth = 1;
  c.stroke();
  c.save();
  c.strokeStyle = rgba(MUTED, 0.7);
  c.fillStyle = rgba(MUTED, 0.7);
  c.lineWidth = 1.4;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const cx = x + s / 2, cy = y + s / 2;
  if (kind === 'pdb') {
    // 六边形示意
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const px = cx + Math.cos(a) * 7, py = cy + Math.sin(a) * 7;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
    c.stroke();
  } else if (kind === 'chain') {
    c.beginPath();
    c.moveTo(cx - 7, cy + 2);
    c.quadraticCurveTo(cx - 2, cy - 8, cx + 2, cy + 1);
    c.quadraticCurveTo(cx + 6, cy + 8, cx + 8, cy - 2);
    c.stroke();
  } else if (kind === 'ca') {
    // 小矩阵 2×2
    for (let r = 0; r < 2; r++) for (let col = 0; col < 2; col++) {
      c.globalAlpha = 0.35 + (r + col) * 0.2;
      c.fillRect(cx - 6 + col * 7, cy - 6 + r * 7, 5, 5);
    }
  }
  c.restore();
}

function listRow(c, x, y, w, { icon, title, sub }) {
  iconBox(c, x, y + 6, icon);
  txt(c, title, x + 40, y + 18, { font: MONO(16, 500), color: rgba(WHITE, 0.94) });
  if (sub) txt(c, sub, x + 40, y + 38, { font: MONO(13, 400), color: rgba(MUTED, 0.55) });
}

function toggle(c, x, y, on, { leftIcon, rightIcon } = {}) {
  const tw = 56, th = 30, r = 15;
  rr(c, x, y, tw, th, r);
  c.fillStyle = on ? rgba(ACCENT, 0.22) : TRACK;
  c.fill();
  c.strokeStyle = on ? rgba(ACCENT, 0.35) : 'rgba(255,255,255,0.08)';
  c.lineWidth = 1;
  c.stroke();
  // knob
  const kx = on ? x + tw - 15 : x + 15;
  c.beginPath();
  c.arc(kx, y + th / 2, 11, 0, Math.PI * 2);
  c.fillStyle = on ? '#E8ECF4' : rgba(MUTED, 0.45);
  c.fill();
  // tiny glyphs
  c.save();
  c.font = MONO(9, 600);
  c.fillStyle = on ? rgba(ACCENT, 0.9) : rgba(MUTED, 0.4);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if (leftIcon) c.fillText(leftIcon, x + 14, y + th / 2 + 0.5);
  c.fillStyle = on ? rgba(MUTED, 0.35) : rgba(WHITE, 0.55);
  if (rightIcon) c.fillText(rightIcon, x + tw - 14, y + th / 2 + 0.5);
  c.restore();
}

function segment(c, x, y, options, active) {
  const h = 30, pad = 3, gap = 2;
  const totalW = options.reduce((s, o) => s + c.measureText(o).width + 28, 0) + pad * 2 + gap * (options.length - 1);
  // measure properly
  c.save();
  c.font = MONO(12, 500);
  const widths = options.map(o => c.measureText(o).width + 28);
  const tw = widths.reduce((a, b) => a + b, 0) + pad * 2 + gap * (options.length - 1);
  rr(c, x, y, tw, h, 10);
  c.fillStyle = TRACK;
  c.fill();
  let cx = x + pad;
  options.forEach((o, i) => {
    const ww = widths[i];
    if (i === active) {
      rr(c, cx, y + pad, ww, h - pad * 2, 7);
      c.fillStyle = rgba(WHITE, 0.12);
      c.fill();
      c.strokeStyle = rgba(ACCENT, 0.35);
      c.lineWidth = 1;
      c.stroke();
    }
    txt(c, o, cx + ww / 2, y + h / 2 + 1, {
      font: MONO(12, i === active ? 600 : 500),
      color: i === active ? rgba(WHITE, 0.94) : rgba(MUTED, 0.5),
      align: 'center',
      baseline: 'middle',
    });
    cx += ww + gap;
  });
  c.restore();
  return tw;
}

function selectPill(c, x, y, label) {
  c.save();
  c.font = MONO(13, 500);
  const tw = c.measureText(label).width + 36;
  rr(c, x - tw, y, tw, 30, 10);
  c.fillStyle = 'rgba(255,255,255,0.06)';
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.10)';
  c.lineWidth = 1;
  c.stroke();
  txt(c, label, x - tw + 12, y + 20, { font: MONO(13, 500), color: rgba(WHITE, 0.88) });
  // chevron
  c.strokeStyle = rgba(MUTED, 0.55);
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(x - 18, y + 12);
  c.lineTo(x - 14, y + 17);
  c.lineTo(x - 10, y + 12);
  c.stroke();
  c.restore();
  return tw;
}

function controlRow(c, x, y, w, label, drawRight) {
  txt(c, label, x, y + 20, { font: MONO(14, 500), color: rgba(MUTED, 0.62) });
  drawRight(c, x + w, y);
}

function drawProteinClip(c, img, x, y, w, h, r, { sx = 0.42, sy = 0.08, sw = 0.55, sh = 0.72, alpha = 1 } = {}) {
  if (!img) return;
  c.save();
  rr(c, x, y, w, h, r);
  c.clip();
  c.globalAlpha = alpha;
  const iw = img.width, ih = img.height;
  c.drawImage(img, iw * sx, ih * sy, iw * sw, ih * sh, x, y, w, h);
  // 边缘柔化
  const g = c.createLinearGradient(x, y, x + w * 0.35, y);
  g.addColorStop(0, 'rgba(26,29,39,0.55)');
  g.addColorStop(1, 'rgba(26,29,39,0)');
  c.fillStyle = g;
  c.fillRect(x, y, w, h);
  c.restore();
}

function drawProteinPeek(c, img, cardX, cardY, cardW, cardH) {
  if (!img) return;
  // 溢出右上角：先画蛋白，再被卡面遮住左下
  const pw = 420, ph = 380;
  const px = cardX + cardW - 280;
  const py = cardY - 40;
  c.save();
  c.globalAlpha = 0.92;
  // 软遮罩椭圆区域
  c.beginPath();
  c.ellipse(px + pw * 0.45, py + ph * 0.5, pw * 0.48, ph * 0.42, -0.15, 0, Math.PI * 2);
  c.clip();
  const iw = img.width, ih = img.height;
  c.drawImage(img, iw * 0.38, ih * 0.05, iw * 0.55, ih * 0.75, px, py, pw, ph);
  c.restore();
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// ── 方案 1｜产品 popover ─────────────────────────────────────────
function drawScheme1(c, img) {
  deepBg(c);
  const cw = 920, ch = 640, cr = 32;
  const cx = (W - cw) / 2, cy = (H - ch) / 2;

  // 蛋白先探出（在卡阴影之下会穿过）
  drawProteinPeek(c, img, cx, cy, cw, ch);

  cardShadow(c, cx, cy, cw, ch, cr);

  // 卡面再盖一层，但右上挖空让蛋白露出来 —— 用 clip 反相：先整卡，再在右上半透明叠蛋白
  c.save();
  rr(c, cx, cy, cw, ch, cr);
  c.clip();
  // 右上蛋白叠在卡内（半透明，像插画压在列表上）
  if (img) {
    c.globalAlpha = 0.55;
    const iw = img.width, ih = img.height;
    c.drawImage(img, iw * 0.40, ih * 0.02, iw * 0.52, ih * 0.70, cx + 480, cy - 20, 480, 360);
    c.globalAlpha = 1;
    // 左侧渐隐，保证列表可读
    const g = c.createLinearGradient(cx + 420, cy, cx + 720, cy);
    g.addColorStop(0, CARD);
    g.addColorStop(0.45, 'rgba(26,29,39,0.85)');
    g.addColorStop(1, 'rgba(26,29,39,0)');
    c.fillStyle = g;
    c.fillRect(cx, cy, cw, 360);
  }
  c.restore();

  // 列表区
  const lx = cx + 36, ly = cy + 36;
  listRow(c, lx, ly, 480, { icon: 'pdb', title: 'PDB 7OW6', sub: 'KRAS G12D · HLA-A*11:01' });
  listRow(c, lx, ly + 72, 480, { icon: 'chain', title: 'Chain map', sub: 'A · B · β2M' });
  listRow(c, lx, ly + 144, 480, { icon: 'ca', title: 'Cα contact', sub: 'distance matrix · 1BRS' });

  divider(c, cx + 28, cy + 280, cw - 56);

  // 控件区
  const rx = cx + 36, rw = cw - 72;
  let ry = cy + 312;
  controlRow(c, rx, ry, rw, 'Display', (cc, right, y) => {
    toggle(cc, right - 56, y, true, { leftIcon: 'A', rightIcon: 'R' });
  });
  ry += 56;
  controlRow(c, rx, ry, rw, 'View', (cc, right, y) => {
    cc.save();
    cc.font = MONO(12, 500);
    const opts = ['Cartoon', 'Surface'];
    const widths = opts.map(o => cc.measureText(o).width + 28);
    const tw = widths.reduce((a, b) => a + b, 0) + 6 + 2;
    segment(cc, right - tw, y, opts, 0);
    cc.restore();
  });
  ry += 56;
  controlRow(c, rx, ry, rw, 'Residue', (cc, right, y) => {
    selectPill(cc, right, y, 'G12D');
  });

  // 卡底细字
  txt(c, 'STRUCTURE WORKBENCH  ·  pMHC', cx + 36, cy + ch - 28, {
    font: MONO(12, 400), color: rgba(MUTED, 0.38),
  });
}

// ── 方案 2｜结构工作台 ───────────────────────────────────────────
function drawScheme2(c, img) {
  deepBg(c);
  const cw = 940, ch = 720, cr = 30;
  const cx = (W - cw) / 2, cy = (H - ch) / 2;
  cardShadow(c, cx, cy, cw, ch, cr);

  // 顶栏
  txt(c, 'STRUCTURE', cx + 36, cy + 42, { font: MONO(13, 600), color: rgba(ACCENT, 0.85) });
  txt(c, '7OW6', cx + cw - 36, cy + 42, {
    font: MONO(13, 500), color: rgba(MUTED, 0.5), align: 'right',
  });
  divider(c, cx + 28, cy + 58, cw - 56);

  // 左 meta
  const lx = cx + 36;
  let ly = cy + 88;
  const metas = [
    ['COMPLEX', 'KRAS G12D / HLA-A*11:01'],
    ['CHAINS', 'A  ·  B  ·  β2M'],
    ['RESOL.', '2.10 Å'],
  ];
  metas.forEach(([k, v]) => {
    txt(c, k, lx, ly, { font: MONO(12, 500), color: rgba(MUTED, 0.45) });
    txt(c, v, lx, ly + 24, { font: MONO(16, 500), color: rgba(WHITE, 0.92) });
    ly += 72;
  });

  // 右视窗
  const vx = cx + 400, vy = cy + 78, vw = 500, vh = 300;
  rr(c, vx, vy, vw, vh, 16);
  c.fillStyle = '#0E1118';
  c.fill();
  drawProteinClip(c, img, vx, vy, vw, vh, 16, { sx: 0.28, sy: 0.05, sw: 0.65, sh: 0.78, alpha: 1 });
  rr(c, vx, vy, vw, vh, 16);
  c.strokeStyle = 'rgba(255,255,255,0.10)';
  c.lineWidth = 1.2;
  c.stroke();
  // 视窗角标
  txt(c, 'RIBBON', vx + 14, vy + vh - 16, { font: MONO(11, 500), color: rgba(MUTED, 0.5) });
  txt(c, 't = 4.2 s', vx + vw - 14, vy + vh - 16, {
    font: MONO(11, 500), color: rgba(MUTED, 0.45), align: 'right',
  });

  divider(c, cx + 28, cy + 420, cw - 56);

  // 控件
  const rx = cx + 36, rw = cw - 72;
  let ry = cy + 452;
  controlRow(c, rx, ry, rw, 'Display', (cc, right, y) => {
    toggle(cc, right - 56, y, false, { leftIcon: 'A', rightIcon: 'R' });
  });
  ry += 56;
  controlRow(c, rx, ry, rw, 'View', (cc, right, y) => {
    cc.save();
    cc.font = MONO(12, 500);
    const opts = ['Cartoon', 'Surface'];
    const widths = opts.map(o => cc.measureText(o).width + 28);
    const tw = widths.reduce((a, b) => a + b, 0) + 6 + 2;
    segment(cc, right - tw, y, opts, 1);
    cc.restore();
  });
  ry += 56;
  controlRow(c, rx, ry, rw, 'Residue', (cc, right, y) => {
    selectPill(cc, right, y, 'ALL');
  });

  txt(c, 'WORKBENCH  ·  ASCII ↔ RIBBON', cx + 36, cy + ch - 28, {
    font: MONO(12, 400), color: rgba(MUTED, 0.38),
  });
}

// ── 方案 3｜极简一控（默认展示中间层 Sketch）────────────────────
function drawScheme3(c, img) {
  deepBg(c);
  const cw = 780, ch = 440, cr = 32;
  const cx = (W - cw) / 2, cy = (H - ch) / 2 - 20;

  drawProteinPeek(c, img, cx, cy, cw, ch);
  cardShadow(c, cx, cy, cw, ch, cr);

  c.save();
  rr(c, cx, cy, cw, ch, cr);
  c.clip();
  if (img) {
    c.globalAlpha = 0.85;
    const iw = img.width, ih = img.height;
    c.drawImage(img, iw * 0.36, ih * 0.0, iw * 0.55, ih * 0.72, cx + 260, cy - 20, 560, 400);
    c.globalAlpha = 1;
    const g = c.createLinearGradient(cx + 180, cy, cx + 500, cy);
    g.addColorStop(0, CARD);
    g.addColorStop(0.5, 'rgba(26,29,39,0.88)');
    g.addColorStop(1, 'rgba(26,29,39,0)');
    c.fillStyle = g;
    c.fillRect(cx, cy, cw, ch);
  }
  c.restore();

  txt(c, 'PDB 7OW6', cx + 40, cy + 52, { font: MONO(22, 600), color: rgba(WHITE, 0.94) });
  txt(c, 'KRAS G12D · pMHC', cx + 40, cy + 82, { font: MONO(14, 400), color: rgba(MUTED, 0.55) });

  // 层 chip：标明当前是 Sketch（中间更细的结构层）
  const chipY = cy + 118;
  c.save();
  c.font = MONO(13, 600);
  const chipLabel = '■  LAYER  SKETCH';
  const chipW = c.measureText(chipLabel).width + 28;
  rr(c, cx + 40, chipY, chipW, 32, 10);
  c.fillStyle = 'rgba(255,255,255,0.92)';
  c.fill();
  txt(c, chipLabel, cx + 40 + 14, chipY + 21, {
    font: MONO(13, 600), color: 'rgba(20,24,32,0.92)',
  });
  // 副 chip：RMSD
  const chip2 = 'RMSD  0.42 Å';
  const chip2W = c.measureText(chip2).width + 24;
  rr(c, cx + 40 + chipW + 10, chipY, chip2W, 32, 10);
  c.fillStyle = 'rgba(255,255,255,0.08)';
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.12)';
  c.lineWidth = 1;
  c.stroke();
  txt(c, chip2, cx + 40 + chipW + 22, chipY + 21, {
    font: MONO(13, 500), color: rgba(WHITE, 0.78),
  });
  c.restore();

  divider(c, cx + 32, cy + 180, cw - 64);

  // Display：三态分段，选中 Sketch（原站中间轮廓层）
  controlRow(c, cx + 40, cy + 212, cw - 80, 'Display', (cc, right, y) => {
    cc.save();
    cc.font = MONO(12, 500);
    const opts = ['ASCII', 'Sketch', 'Ribbon'];
    const widths = opts.map(o => cc.measureText(o).width + 26);
    const tw = widths.reduce((a, b) => a + b, 0) + 6 + 4;
    segment(cc, right - tw, y, opts, 1);
    cc.restore();
  });

  txt(c, 'ASCII  →  SKETCH  →  RIBBON', cx + 40, cy + ch - 36, {
    font: MONO(12, 400), color: rgba(MUTED, 0.4),
  });
}

// ── 三层纯态对照条 ───────────────────────────────────────────────
function drawLayers(c, modes) {
  c.fillStyle = '#0C0E14';
  c.fillRect(0, 0, W, 420);
  const labels = [
    ['ASCII', '字符场'],
    ['SKETCH', '轮廓线稿 · 更细结构层'],
    ['RIBBON', '实体丝带'],
  ];
  const keys = ['ascii', 'sketch', 'ribbon'];
  const gap = 24, panelW = (W - gap * 4) / 3, panelH = 320, py = 56;
  keys.forEach((k, i) => {
    const px = gap + i * (panelW + gap);
    rr(c, px, py, panelW, panelH, 16);
    c.fillStyle = '#10131A';
    c.fill();
    const img = modes[k];
    if (img) {
      c.save();
      rr(c, px, py, panelW, panelH, 16);
      c.clip();
      // 蛋白居中裁切
      const iw = img.width, ih = img.height;
      const scale = Math.max(panelW / (iw * 0.55), panelH / (ih * 0.7));
      const dw = iw * 0.55 * scale, dh = ih * 0.7 * scale;
      c.drawImage(img, iw * 0.22, ih * 0.05, iw * 0.55, ih * 0.7,
        px + (panelW - dw) / 2, py + (panelH - dh) / 2 - 8, dw, dh);
      c.restore();
    }
    rr(c, px, py, panelW, panelH, 16);
    c.strokeStyle = i === 1 ? rgba(ACCENT, 0.45) : 'rgba(255,255,255,0.08)';
    c.lineWidth = i === 1 ? 1.6 : 1;
    c.stroke();
    txt(c, labels[i][0], px + 16, py + panelH - 28, {
      font: MONO(14, 600), color: i === 1 ? rgba(ACCENT, 0.95) : rgba(WHITE, 0.9),
    });
    txt(c, labels[i][1], px + 16, py + panelH - 10, {
      font: MONO(11, 400), color: rgba(MUTED, 0.5),
    });
  });
  txt(c, 'proteinbase hero · same pose · forceMode 0 / 1 / 2', gap, 36, {
    font: MONO(12, 400), color: rgba(MUTED, 0.45),
  });
}

// ── boot ─────────────────────────────────────────────────────────
async function main() {
  const blendUrl = new URL('./assets/frames/f_180.webp', import.meta.url).href;
  const modeUrls = {
    ascii: new URL('./assets/modes/ascii.webp', import.meta.url).href,
    sketch: new URL('./assets/modes/sketch.webp', import.meta.url).href,
    ribbon: new URL('./assets/modes/ribbon.webp', import.meta.url).href,
  };
  let blend = null;
  const modes = {};
  try {
    [blend, modes.ascii, modes.sketch, modes.ribbon] = await Promise.all([
      loadImage(blendUrl),
      loadImage(modeUrls.ascii),
      loadImage(modeUrls.sketch),
      loadImage(modeUrls.ribbon),
    ]);
  } catch (e) {
    console.warn('frames missing', e);
  }

  const jobs = [
    ['s1', (c) => drawScheme1(c, blend)],
    ['s2', (c) => drawScheme2(c, blend)],
    ['s3', (c) => drawScheme3(c, modes.sketch || blend)],
    ['layers', (c) => drawLayers(c, modes)],
  ];
  for (const [id, fn] of jobs) {
    const canvas = document.getElementById(id);
    if (!canvas) continue;
    const c = canvas.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    fn(c);
  }
  window.previewReady = true;
}

main();
