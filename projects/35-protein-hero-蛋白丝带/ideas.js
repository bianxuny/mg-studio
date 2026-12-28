// ════════════════════════════════════════════════════════════════
//  35 蛋白丝带 · 四个方向的静帧确认（每张 1064×766）
//  全部从真实渲染帧派生：assets/modes/ribbon.webp + 300 帧姿态循环
//    1 折叠     序列字符 → 螺旋 → 实体（三段递进）
//    2 点阵半调  亮度 → 大小不一的圆点，深底 / 白底两版
//    3 蛋白晶体  等距地面上的分子阵列，每格一个真实姿态
//    4 等高线    等亮度轮廓线 + 断层切片堆栈
//  两个半幅的方案都按「面板坐标重新采样」，而不是把整图缩一半——
//  这样每一格里都是完整的分子，线宽和点径也不会被缩放吃掉。
// ════════════════════════════════════════════════════════════════

const W = 1064, H = 766;
const CYAN = [13, 162, 231];
const ICE = [200, 246, 255];
const BLUE = [12, 78, 203];

const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

function load(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('load failed: ' + src));
    im.src = src;
  });
}

// 真实渲染帧 → 亮度图 / alpha 图（0..1）
function readMaps(img) {
  const c = cv(W, H);
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, W, H).data;
  const L = new Float32Array(W * H), A = new Float32Array(W * H);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const a = d[i + 3] / 255;
    A[p] = a;
    L[p] = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255 * a;
  }
  return { L, A };
}

// 渲染帧本身对比度很低（亮度 p5≈0.21 · p95≈0.91，均匀偏亮），
// 直接映射会让半调和等高线全部挤在最大档。这里按内容区的分位数拉一次对比度。
function stretch(L, A, { lo = 0.02, hi = 0.985 } = {}) {
  const v = [];
  for (let i = 0; i < L.length; i += 7) if (A[i] > 0.15) v.push(L[i]);
  v.sort((a, b) => a - b);
  const q = (p) => v[Math.min(v.length - 1, Math.floor((v.length - 1) * p))];
  const a = q(lo), b = q(hi);
  const out = new Float32Array(L.length);
  const k = 1 / Math.max(1e-6, b - a);
  for (let i = 0; i < L.length; i++) out[i] = Math.min(1, Math.max(0, (L[i] - a) * k));
  return { Ln: out, range: [a, b] };
}

// 分子的实际占位（用来把每一格都摆正）
function contentBox(A, thresh = 0.06) {
  let minx = W, miny = H, maxx = 0, maxy = 0;
  for (let y = 0; y < H; y += 2) {
    for (let x = 0; x < W; x += 2) {
      if (A[y * W + x] > thresh) {
        if (x < minx) minx = x; if (x > maxx) maxx = x;
        if (y < miny) miny = y; if (y > maxy) maxy = y;
      }
    }
  }
  return { minx, miny, maxx, maxy, w: maxx - minx, h: maxy - miny, cx: (minx + maxx) / 2, cy: (miny + maxy) / 2 };
}

// 面板内的「适配变换」：把分子 bbox 等比放进一格
function fitTo(panelX, panelW, panelH, box, { padX = 46, padTop = 54, padBottom = 54 } = {}) {
  const s = Math.min((panelW - padX * 2) / box.w, (panelH - padTop - padBottom) / box.h);
  const cxT = panelX + panelW / 2;
  const cyT = padTop + (panelH - padTop - padBottom) / 2;
  return {
    s, cxT, cyT,
    toS: (sx, sy) => [cxT + (sx - box.cx) * s, cyT + (sy - box.cy) * s],
    // 屏幕 → 源图（最近邻，够用且快）
    toL: (px, py) => [Math.round(box.cx + (px - cxT) / s), Math.round(box.cy + (py - cyT) / s)],
  };
}

function bgFill(ctx, x, y, w, h, top = '#0C0E14', bottom = '#10131B') {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

// ────────────────────────────────────────────────────────────────
//  1 · 折叠：序列（一行字符）→ 螺旋（字符卷成螺旋）→ 实体丝带
// ────────────────────────────────────────────────────────────────
const AA = 'ACDEFGHIKLMNPQRSTVWY';

// 把整幅丝带按 fit 变换到某一格（保持宽高比）
function drawFitted(ctx, ribbon, box, fit) {
  ctx.save();
  ctx.translate(fit.cxT, fit.cyT);
  ctx.scale(fit.s, fit.s);
  ctx.drawImage(ribbon, -box.cx, -box.cy);
  ctx.restore();
}

// 幽灵版：同样按 fit 变换，但整体乘一层从左到右渐显的 alpha
function ghostRibbon(ribbon, box, fit, alpha) {
  const t = cv(W, H);
  const x = t.getContext('2d');
  drawFitted(x, ribbon, box, fit);
  x.globalCompositeOperation = 'destination-in';
  const g = x.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.55, `rgba(0,0,0,${alpha * 0.55})`);
  g.addColorStop(1, `rgba(0,0,0,${alpha})`);
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  return t;
}

function drawFold(ribbon, box) {
  const c = cv(W, H);
  const ctx = c.getContext('2d');
  bgFill(ctx, 0, 0, W, H);
  const pw = W / 3;

  // ① 序列：一段被测序的肽链，字符明暗 = 可信度
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, pw, H); ctx.clip();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const rows = 5, lh = 42;
  for (let r = 0; r < rows; r++) {
    const y = H / 2 + (r - (rows - 1) / 2) * lh;
    const a0 = 0.72 - Math.abs(r - (rows - 1) / 2) * 0.13;
    for (let i = 0; i < 21; i++) {
      const x = 34 + i * 15.4;
      const conf = 0.30 + 0.70 * Math.abs(Math.sin(i * 1.7 + r * 2.3));
      ctx.font = `500 ${12 + 4 * conf}px Menlo, ui-monospace, monospace`;
      ctx.fillStyle = rgba(ICE, a0 * (0.35 + 0.65 * conf));
      ctx.fillText(AA[(i * 7 + r * 3 + 5) % 20], x, y);
    }
  }
  // 行尾渐隐
  const g1 = ctx.createLinearGradient(pw - 150, 0, pw, 0);
  g1.addColorStop(0, 'rgba(14,17,24,0)');
  g1.addColorStop(1, 'rgba(14,17,24,0.96)');
  ctx.fillStyle = g1;
  ctx.fillRect(pw - 150, 0, 150, H);
  ctx.restore();

  // ② 螺旋：字符沿一条半径起伏的螺旋卷起来，越靠右越密、越亮
  ctx.save();
  ctx.beginPath(); ctx.rect(pw, 0, pw, H); ctx.clip();
  // 右侧先垫一层极淡的真实丝带，暗示「字正在变成实体」
  const fit2 = fitTo(pw, pw, H, box, { padX: 50, padTop: 70, padBottom: 70 });
  ctx.globalAlpha = 1;
  ctx.drawImage(ghostRibbon(ribbon, box, fit2, 0.20), 0, 0);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const N = 620;
  const cx = pw + pw / 2 + 6, cy = H / 2;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const ang = t * Math.PI * 2 * 4.6;
    const rad = 30 + 104 * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.96));
    const open = 1 - Math.pow(t, 0.62);              // 右端收拢
    const x = cx + (pw * 0.62) * (t - 0.5) + Math.cos(ang) * rad * open * 0.62;
    const y = cy + Math.sin(ang) * rad * (0.30 + 0.70 * open) * 0.78;
    const depth = (Math.sin(ang) + 1) / 2;
    const a = (0.16 + 0.80 * depth) * (0.55 + 0.45 * (1 - open));
    ctx.font = `500 ${(9 + 7 * depth).toFixed(1)}px Menlo, ui-monospace, monospace`;
    ctx.fillStyle = rgba(depth > 0.55 ? ICE : CYAN, a);
    ctx.fillText(AA[(i * 3 + 11) % 20], x, y);
  }
  ctx.restore();

  // ③ 实体：真实丝带摆正到第三格中央
  ctx.save();
  ctx.beginPath(); ctx.rect(pw * 2, 0, pw, H); ctx.clip();
  const fit3 = fitTo(pw * 2, pw, H, box, { padX: 50, padTop: 70, padBottom: 70 });
  drawFitted(ctx, ribbon, box, fit3);
  // 左缘几颗正在接力的字
  const rw = box.w * fit3.s, rh = box.h * fit3.s;
  for (let i = 0; i < 60; i++) {
    const ang = -2.75 + (i / 60) * 2.1;
    const r = rw * 0.42 + (i % 7) * rw * 0.05;
    const x = fit3.cxT + Math.cos(ang) * r * 1.05;
    const y = fit3.cyT + Math.sin(ang) * r * 0.9;
    if (x < pw * 2 - 10) continue;
    ctx.fillStyle = rgba(ICE, 0.06 + 0.55 * (1 - i / 60));
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + (i % 3) * 0.85, 0, 7);
    ctx.fill();
  }
  ctx.restore();

  // 接缝压暗，读成一条连续的时间线
  for (const sx of [pw, pw * 2]) {
    const g = ctx.createLinearGradient(sx - 60, 0, sx + 60, 0);
    g.addColorStop(0, 'rgba(14,17,24,0)');
    g.addColorStop(0.5, 'rgba(14,17,24,0.42)');
    g.addColorStop(1, 'rgba(14,17,24,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - 60, 0, 120, H);
  }
  return c;
}

// ────────────────────────────────────────────────────────────────
//  2 · 点阵半调：真实亮度决定圆点大小，两格同构、两种底色
// ────────────────────────────────────────────────────────────────
function sampleMean(L, toL, x0, y0, cell) {
  let s = 0, n = 0;
  for (let y = y0; y < y0 + cell; y += 2) {
    for (let x = x0; x < x0 + cell; x += 2) {
      const [sx, sy] = toL(x, y);
      if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
      s += L[sy * W + sx]; n++;
    }
  }
  return n ? s / n : 0;
}

function halftonePanel(panelX, panelW, fit, L, { cell = 11, color, bg }) {
  const c = cv(W, H);
  const ctx = c.getContext('2d');
  ctx.save();
  ctx.beginPath(); ctx.rect(panelX, 0, panelW, H); ctx.clip();
  ctx.fillStyle = bg;
  ctx.fillRect(panelX, 0, panelW, H);
  const cols = Math.ceil(panelW / cell), rows = Math.ceil(H / cell);
  const rMax = cell * 0.5;                 // 直径封顶 = 格距，点与点不粘连
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const x0 = panelX + gx * cell, y0 = gy * cell;
      const l = sampleMean(L, fit.toL, x0, y0, cell);
      if (l < 0.035) continue;
      // 半调：点面积 ∝ 亮度（均值取样，暗处收得住）
      const r = rMax * Math.pow(Math.min(1, l), 1.15);
      if (r < 0.7) continue;
      ctx.fillStyle = rgba(color, Math.min(1, 0.45 + l * 1.4));
      ctx.beginPath();
      ctx.arc(x0 + cell / 2, y0 + cell / 2, r, 0, 7);
      ctx.fill();
    }
  }
  // 白底格：给一层极淡的网格点说明"格子"也是画面的一部分
  if (bg === '#FFFFFF') {
    ctx.fillStyle = 'rgba(12,78,203,0.12)';
    for (let y = 9; y < H; y += 22) for (let x = panelX + 9; x < panelX + panelW; x += 22) ctx.fillRect(x, y, 1, 1);
  }
  ctx.restore();
  return c;
}

function drawHalftone(L, box) {
  const c = cv(W, H);
  const ctx = c.getContext('2d');
  const pw = W / 2;
  const fitL = fitTo(0, pw, H, box, { padX: 40, padTop: 58, padBottom: 58 });
  const fitR = fitTo(pw, pw, H, box, { padX: 40, padTop: 58, padBottom: 58 });
  ctx.drawImage(halftonePanel(0, pw, fitL, L, { cell: 10.5, color: ICE, bg: '#0B0E15' }), 0, 0);
  ctx.drawImage(halftonePanel(pw, pw, fitR, L, { cell: 10.5, color: BLUE, bg: '#FFFFFF' }), 0, 0);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.fillRect(pw - 1, 0, 2, H);
  return c;
}

// ────────────────────────────────────────────────────────────────
//  3 · 蛋白晶体：等距地面 + 分子阵列（每格一个真实姿态）
// ────────────────────────────────────────────────────────────────
function cropToContent(img, pad = 8) {
  const c = cv(W, H);
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, W, H).data;
  let minx = W, miny = H, maxx = 0, maxy = 0;
  for (let y = 0; y < H; y += 2) {
    for (let xx = 0; xx < W; xx += 2) {
      if (d[(y * W + xx) * 4 + 3] > 10) {
        if (xx < minx) minx = xx; if (xx > maxx) maxx = xx;
        if (y < miny) miny = y; if (y > maxy) maxy = y;
      }
    }
  }
  minx = Math.max(0, minx - pad); miny = Math.max(0, miny - pad);
  maxx = Math.min(W, maxx + pad); maxy = Math.min(H, maxy + pad);
  const out = cv(maxx - minx, maxy - miny);
  out.getContext('2d').drawImage(img, minx, miny, maxx - minx, maxy - miny, 0, 0, maxx - minx, maxy - miny);
  return out;
}

function drawCrystal(sprites) {
  const c = cv(W, H);
  const ctx = c.getContext('2d');
  bgFill(ctx, 0, 0, W, H, '#090B11', '#10131C');

  const C30 = Math.cos(Math.PI / 6), S30 = Math.sin(Math.PI / 6);
  const u = 92;
  const OX = W * 0.5, OY = H * 0.33;
  const iso = (X, Y, Z) => [OX + (X - Z) * C30 * u, OY + ((X + Z) * S30 - Y) * u, X + Z];

  // 等距地面
  ctx.lineWidth = 1;
  const ext = 2.4;
  for (let i = -ext; i <= ext + 1e-6; i += 0.5) {
    for (const [a, b] of [[[i, -ext], [i, ext]], [[-ext, i], [ext, i]]]) {
      const [x0, y0] = iso(a[0], 0, a[1]);
      const [x1, y1] = iso(b[0], 0, b[1]);
      const e = Math.max(0, 1 - Math.abs(i) / ext);
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, rgba(CYAN, 0));
      g.addColorStop(0.5, rgba(CYAN, 0.12 * e));
      g.addColorStop(1, rgba(CYAN, 0));
      ctx.strokeStyle = g;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
  }

  // 4×4 交错点阵，按深度远 → 近
  const pts = [];
  for (let gx = 0; gx < 4; gx++) for (let gz = 0; gz < 4; gz++) {
    const X = gx - 1.5, Z = gz - 1.5;
    const [sx, sy, depth] = iso(X, 0, Z);
    pts.push({ sx, sy, depth });
  }
  pts.sort((a, b) => a.depth - b.depth);
  const dmin = pts[0].depth, dmax = pts[pts.length - 1].depth;

  let k = 0;
  for (const p of pts) {
    const t = (p.depth - dmin) / Math.max(1e-6, dmax - dmin);
    const sp = sprites[(k++ * 5) % sprites.length];
    const h = 74 + 46 * t;
    const w = h * sp.width / sp.height;
    const alpha = 0.26 + 0.74 * Math.pow(t, 0.85);
    const g = ctx.createRadialGradient(p.sx, p.sy, 2, p.sx, p.sy, h * 0.55);
    g.addColorStop(0, rgba(CYAN, 0.09 * alpha));
    g.addColorStop(1, rgba(CYAN, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(p.sx, p.sy, h * 0.5, h * 0.2, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.drawImage(sp, p.sx - w / 2, p.sy - h * 0.78, w, h);
    ctx.globalAlpha = 1;
  }

  // 前景样本：一颗主分子，给整片阵列一个焦点
  const hero = sprites[0];
  const hh = 250;
  const hw = hh * hero.width / hero.height;
  const cx = W * 0.5, cy = H * 0.72;
  const halo = ctx.createRadialGradient(cx, cy, 10, cx, cy, 330);
  halo.addColorStop(0, rgba(CYAN, 0.13));
  halo.addColorStop(1, rgba(CYAN, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(hero, cx - hw / 2, cy - hh / 2, hw, hh);
  return c;
}

// ────────────────────────────────────────────────────────────────
//  4 · 等高线 / 断层扫描
// ────────────────────────────────────────────────────────────────
function contourPanel(panelX, panelW, fit, L, { levels = 15, color, bg }) {
  const c = cv(W, H);
  const ctx = c.getContext('2d');
  ctx.save();
  ctx.beginPath(); ctx.rect(panelX, 0, panelW, H); ctx.clip();
  ctx.fillStyle = bg;
  ctx.fillRect(panelX, 0, panelW, H);

  const img = ctx.createImageData(panelW, H);
  const o = img.data;
  const lv = (px, py) => {
    const [sx, sy] = fit.toL(px, py);
    if (sx < 0 || sy < 0 || sx >= W || sy >= H) return -1;
    return Math.floor(Math.min(1, L[sy * W + sx]) * levels);
  };
  for (let y = 0; y < H - 1; y++) {
    for (let x = 0; x < panelW; x++) {
      const px = panelX + x;
      const [sx, sy] = fit.toL(px, y);
      if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
      const v = L[sy * W + sx];
      if (v < 0.012) continue;
      const b = lv(px, y);
      const edge = b !== lv(px + 1, y) || b !== lv(px, y + 1);
      const i = (y * panelW + x) * 4;
      o[i] = color[0]; o[i + 1] = color[1]; o[i + 2] = color[2];
      o[i + 3] = edge ? (70 + 185 * Math.min(1, v * 1.7)) | 0 : (5 + 9 * v) | 0;
    }
  }
  const tmp = cv(panelW, H);
  tmp.getContext('2d').putImageData(img, 0, 0);
  ctx.drawImage(tmp, panelX, 0);
  ctx.restore();
  return c;
}

function silhouetteCanvas(A, box, { s, color }) {
  // 把 alpha 图变成一块实心剪影（只在分子占位内），用来给切片铺底
  const w = Math.ceil(box.w), h = Math.ceil(box.h);
  const c = cv(w, h);
  const x = c.getContext('2d');
  const img = x.createImageData(w, h);
  const o = img.data;
  for (let y = 0; y < h; y++) {
    for (let xx = 0; xx < w; xx++) {
      const a = A[(Math.round(box.miny + y) * W) + Math.round(box.minx + xx)] || 0;
      if (a < 0.18) continue;
      const i = (y * w + xx) * 4;
      o[i] = color[0]; o[i + 1] = color[1]; o[i + 2] = color[2];
      o[i + 3] = Math.min(255, 120 + 135 * a) | 0;
    }
  }
  x.putImageData(img, 0, 0);
  const out = cv(Math.ceil(w * s), Math.ceil(h * s));
  const ox = out.getContext('2d');
  ox.imageSmoothingEnabled = true;
  ox.imageSmoothingQuality = 'high';
  ox.drawImage(c, 0, 0, out.width, out.height);
  return out;
}

function drawContour(L, A, box, fit) {
  const c = cv(W, H);
  const ctx = c.getContext('2d');
  const pw = W / 2;

  // 左：等亮度轮廓线（地形图）
  ctx.drawImage(contourPanel(0, pw, fit, L, { levels: 16, color: ICE, bg: '#0B0E15' }), 0, 0);

  // 右：断层堆栈 —— 把真实渲染横向切成薄片，沿对角线错位叠起
  ctx.save();
  ctx.beginPath(); ctx.rect(pw, 0, pw, H); ctx.clip();
  ctx.fillStyle = '#0B0E15';
  ctx.fillRect(pw, 0, pw, H);

  const s = Math.min((pw - 70) / box.w, 0.80);
  const N = 28;                          // 切片层数：少到能看清每一层
  const bh = box.h / N;                  // 源图里每片的高度（源像素）
  const dxStep = 3.0, dyStep = 4.6;
  const sh = bh * s;                     // 每片在画面上的高度
  const stackW = box.w * s + (N - 1) * dxStep;
  const stackH = box.h * s + (N - 1) * dyStep;
  const x0 = pw + (pw - stackW) / 2 - 8;
  const y0 = (H - stackH) / 2;

  // 先把真实渲染裁到盒内、缩到目标尺寸；再配一张同尺寸实心剪影
  const fitS = { s, cxT: box.w * s / 2, cyT: box.h * s / 2 };
  const tmp = cv(Math.ceil(box.w * s), Math.ceil(box.h * s));
  drawFitted(tmp.getContext('2d'), window.__ribbon, box, fitS);
  const solid = silhouetteCanvas(A, box, { s, color: [60, 120, 165] });

  for (let i = 0; i < N; i++) {
    const sy = Math.floor(i * sh), shh = Math.ceil(sh) + 1;
    const t = i / (N - 1);
    const bright = 0.42 + 0.58 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)), 0.9);
    const dy = y0 + i * (sh + dyStep);
    const dxI = x0 + i * dxStep;
    // ① 实心剪影铺底（浅一层），保证每片有体积
    ctx.globalAlpha = 0.34 * bright;
    ctx.drawImage(solid, 0, sy, solid.width, shh, dxI, dy, solid.width, shh);
    // ② 真实纹理压上去
    ctx.globalAlpha = 0.92 * bright;
    ctx.drawImage(tmp, 0, sy, tmp.width, shh, dxI, dy, tmp.width, shh);
    ctx.globalAlpha = 1;
    // ③ 每片下缘一条亮边（只用实心剪影的那一行，所以只在分子真正存在处出现）
    ctx.globalAlpha = 0.55 * bright;
    ctx.drawImage(solid, 0, sy + shh - 2, solid.width, 2, dxI, dy + shh - 2, solid.width, 2);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  return c;
}

// ────────────────────────────────────────────────────────────────
export async function createIdeas(root = './assets/modes') {
  const ribbon = await load(`${root}/ribbon.webp`);
  window.__ribbon = ribbon;
  const { L, A } = readMaps(ribbon);
  const { Ln } = stretch(L, A);          // 拉过对比度的亮度，给半调 / 等高线用
  const box = contentBox(A);
  const pw = W / 2;
  const fit = fitTo(0, pw, H, box, { padX: 40, padTop: 58, padBottom: 58 });

  // 晶体需要多个姿态：从 300 帧循环里抽 16 帧真实姿态
  const poses = Array.from({ length: 16 }, (_, i) => i * 18);
  const sprites = [];
  for (const i of poses) {
    const img = await load(`${root}/ribbon/f_${String(i).padStart(3, '0')}.webp`);
    sprites.push(cropToContent(img));
  }

  return {
    box, fit,
    fold: () => drawFold(ribbon, box),
    halftone: () => drawHalftone(Ln, box),
    crystal: () => drawCrystal(sprites),
    contour: () => drawContour(Ln, A, box, fit),
  };
}
