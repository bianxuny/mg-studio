// 展示态：15 v1 视频 → 半折叠折叠屏
// 机器只有线稿（外轮廓 + 结构线），重点全部放在「这块屏真的在放视频」：
//   黑边衬 → 视频 → 状态栏 → 播放器控件（进度随视频走）→ 玻璃反光
//   折痕以下那半屏是同一帧的重度失焦（环境光），不是靠透视硬掰
// ?t=4.8 冻结到某一帧；?lower=blur|sharp|off

const SRC = '../../exports/15-chain-flow/锁链-card-1080x1244-10s-v1.mp4';

const W = 1000, H = 1280, DPR = 2;
const params = new URLSearchParams(location.search);
const freezeT = params.has('t') ? Number(params.get('t')) : null;
let lowerMode = params.get('lower') || 'blur';

const MONO = '600 19px "IBM Plex Mono", ui-monospace, Menlo, monospace';
const SANS = '600 21px system-ui, -apple-system, "PingFang SC", sans-serif';

// ── 机身几何（线稿用） ──────────────────────────────────────
const G = {
  cx: 500,
  top: 108,
  crease: 872,
  bottom: 1088,
  wTop: 690,
  wCrease: 728,
  wBottom: 772,
  rTop: 64,
  rBot: 58,
  bezel: 13,        // 屏幕到外轮廓的距离
  gap: 9,           // 折痕结构缝
  rot: -0.011,
};

const INK = '#252B31';
const INK_SOFT = '#4A525B';

// ── 画布 ────────────────────────────────────────────────────
const canvas = document.getElementById('duo');
const ctx = canvas.getContext('2d');
canvas.width = W * DPR; canvas.height = H * DPR;
ctx.scale(DPR, DPR);

// ── 视频源 ──────────────────────────────────────────────────
const video = document.createElement('video');
video.src = SRC;
video.muted = true; video.loop = true; video.playsInline = true; video.preload = 'auto';
video.style.cssText = 'position:fixed;left:-4000px;top:0;width:1080px;height:1244px;opacity:0;pointer-events:none';
document.body.appendChild(video);

// ── 几何工具 ────────────────────────────────────────────────
function taperPath(y0, y1, w0, w1, rTop = 0, rBot = 0) {
  const c = G.cx, l0 = c - w0 / 2, r0 = c + w0 / 2, l1 = c - w1 / 2, r1 = c + w1 / 2;
  ctx.beginPath();
  ctx.moveTo(l0, y0 + rTop);
  if (rTop) ctx.arcTo(l0, y0, l0 + rTop, y0, rTop);
  ctx.lineTo(r0 - rTop, y0);
  if (rTop) ctx.arcTo(r0, y0, r0, y0 + rTop, rTop);
  ctx.lineTo(r1, y1 - rBot);
  if (rBot) ctx.arcTo(r1, y1, r1 - rBot, y1, rBot);
  ctx.lineTo(l1 + rBot, y1);
  if (rBot) ctx.arcTo(l1, y1, l1, y1 - rBot, rBot);
  ctx.closePath();
}

// 视频按 cover 整张铺进屏幕矩形，再用屏幕路径裁掉边缘
function upperScreen() {
  const b = G.bezel;
  return {
    y0: G.top + b, y1: G.crease - b,
    w0: G.wTop - b * 2, w1: G.wCrease - b * 2,
    rTop: G.rTop - b, rBot: 5,
  };
}
// 下屏矩形
function lowerScreen() {
  const b = G.bezel, y0 = G.crease + G.gap;
  return {
    y0: y0 + b, y1: G.bottom - b,
    w0: G.wCrease - b * 2, w1: G.wBottom - b * 2,
    rTop: 5, rBot: G.rBot - b,
  };
}

// 视频按 cover 整张铺进屏幕矩形，再用屏幕路径裁掉边缘
// （透视量很小，不逐行拼接，避免重采样出来的条纹）
function drawUpperContent(r) {
  const aspect = ((r.w0 + r.w1) / 2) / (r.y1 - r.y0);
  const vw = video.videoWidth || 1080, vh = video.videoHeight || 1244;
  let cw = vw, ch = vw / aspect;
  if (ch > vh) { ch = vh; cw = vh * aspect; }
  const wmax = Math.max(r.w0, r.w1);
  ctx.drawImage(video, (vw - cw) / 2, (vh - ch) / 2, cw, ch,
    G.cx - wmax / 2, r.y0, wmax, r.y1 - r.y0);
}

// 折过去的下半屏：同一帧往下压扁 + 重度失焦 + 压暗（像另一半屏在环境里亮着）
function drawLowerContent(r) {
  const vw = video.videoWidth || 1080, vh = video.videoHeight || 1244;
  const wmax = Math.max(r.w0, r.w1) + 120;
  ctx.drawImage(video, 0, vh * 0.52, vw, vh * 0.48,
    G.cx - wmax / 2, r.y0 - 10, wmax, (r.y1 - r.y0) + 20);
}

// ── 屏幕上的手机 UI ────────────────────────────────────────
function drawStatusBar(r) {
  const y = r.y0 + 30, pad = 30;
  const left = G.cx - r.w0 / 2 + pad, right = G.cx + r.w1 / 2 - pad;

  // 时钟让到挖孔右边（真机上就是这样）
  ctx.fillStyle = 'rgba(28,32,38,0.82)';
  ctx.font = SANS; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('9:41', left + 52, y);

  // 信号格
  ctx.fillStyle = 'rgba(28,32,38,0.82)';
  for (let i = 0; i < 4; i++) {
    const h = 4 + i * 3, x = right - 78 + i * 7;
    ctx.beginPath(); ctx.roundRect(x, y + 7 - h, 4.5, h, 1.2); ctx.fill();
  }
  // wifi 弧
  ctx.strokeStyle = 'rgba(28,32,38,0.82)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  const wx = right - 44, wy = y + 6;
  for (let i = 0; i < 2; i++) {
    ctx.beginPath(); ctx.arc(wx, wy, 5 + i * 5, -2.5, -0.64); ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(wx, wy, 1.6, 0, Math.PI * 2); ctx.fillStyle = 'rgba(28,32,38,0.82)'; ctx.fill();
  // 电池
  const bx = right - 24, by = y - 6;
  ctx.strokeStyle = 'rgba(28,32,38,0.55)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(bx, by, 22, 12, 3.2); ctx.stroke();
  ctx.fillStyle = 'rgba(28,32,38,0.82)';
  ctx.beginPath(); ctx.roundRect(bx + 2.2, by + 2.2, 14, 7.6, 1.8); ctx.fill();
  ctx.beginPath(); ctx.roundRect(bx + 23.4, by + 4, 2.2, 4, 1); ctx.fill();
}

function drawPlayerBar(r) {
  const dur = video.duration || 10;
  const cur = freezeT != null ? freezeT : (video.currentTime || 0);
  const p = Math.max(0, Math.min(1, cur / dur));

  const padX = 26, barH = 46;
  const x0 = G.cx - r.w0 / 2 + padX, x1 = G.cx + r.w1 / 2 - padX;
  const y1 = r.y1 - 16, y0 = y1 - barH;

  // 控制条底：一层很淡的暗，保证在白色画面上也读得出来
  ctx.save();
  const scrim = ctx.createLinearGradient(0, y0 - 26, 0, y1 + 10);
  scrim.addColorStop(0, 'rgba(20,24,30,0)');
  scrim.addColorStop(1, 'rgba(20,24,30,0.10)');
  ctx.fillStyle = scrim;
  ctx.fillRect(G.cx - r.w0 / 2, y0 - 26, r.w0, y1 + 10 - (y0 - 26));
  ctx.restore();

  // 暂停图标
  const iconX = x0 + 4, iconY = y0 + barH / 2;
  ctx.fillStyle = 'rgba(24,28,34,0.86)';
  ctx.beginPath(); ctx.roundRect(iconX, iconY - 9, 5.5, 18, 1.6); ctx.fill();
  ctx.beginPath(); ctx.roundRect(iconX + 10, iconY - 9, 5.5, 18, 1.6); ctx.fill();

  // 进度条
  const px0 = iconX + 34, px1 = x1 - 108;
  ctx.strokeStyle = 'rgba(24,28,34,0.20)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(px0, iconY); ctx.lineTo(px1, iconY); ctx.stroke();
  ctx.strokeStyle = 'rgba(24,28,34,0.85)';
  ctx.beginPath(); ctx.moveTo(px0, iconY); ctx.lineTo(px0 + (px1 - px0) * p, iconY); ctx.stroke();
  // 进度点
  ctx.fillStyle = '#1B2026';
  ctx.beginPath(); ctx.arc(px0 + (px1 - px0) * p, iconY, 4, 0, Math.PI * 2); ctx.fill();

  // 时间
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  ctx.font = MONO; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(24,28,34,0.72)';
  ctx.fillText(`${fmt(cur)} / ${fmt(dur)}`, x1, iconY);
}

// ── 机身线稿 ────────────────────────────────────────────────
function drawOutline() {
  ctx.lineJoin = 'round';

  // 下半部
  taperPath(G.crease + G.gap, G.bottom, G.wCrease, G.wBottom, 10, G.rBot);
  ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();

  // 上半部
  taperPath(G.top, G.crease, G.wTop, G.wCrease, G.rTop, 10);
  ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();

  // 折痕：两条结构线（外沿 + 内沿），中间是缝
  ctx.lineWidth = 1.2; ctx.strokeStyle = INK_SOFT;
  ctx.beginPath();
  ctx.moveTo(G.cx - G.wCrease / 2 + 4, G.crease);
  ctx.lineTo(G.cx + G.wCrease / 2 - 4, G.crease);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(G.cx - G.wCrease / 2 + 4, G.crease + G.gap);
  ctx.lineTo(G.cx + G.wCrease / 2 - 4, G.crease + G.gap);
  ctx.stroke();

  // 侧键
  const sideT = (y) => (y - G.top) / (G.crease - G.top);
  const sx = (y) => G.cx + (G.wTop + (G.wCrease - G.wTop) * sideT(y)) / 2;
  ctx.lineWidth = 1.6; ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(sx(G.top + 236), G.top + 236);
  ctx.lineTo(sx(G.top + 352), G.top + 352);
  ctx.stroke();

  // 前摄挖孔
  const us = upperScreen();
  ctx.beginPath();
  ctx.arc(G.cx - us.w0 / 2 + 46, us.y0 + 40, 7, 0, Math.PI * 2);
  ctx.lineWidth = 1.4; ctx.strokeStyle = INK_SOFT; ctx.stroke();
}

// ── 一帧 ────────────────────────────────────────────────────
function draw() {
  ctx.clearRect(0, 0, W, H);

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#FBFCFD');
  bg.addColorStop(0.7, '#F3F5F8');
  bg.addColorStop(1, '#ECEEF2');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.translate(G.cx, (G.top + G.bottom) / 2);
  ctx.rotate(G.rot);
  ctx.translate(-G.cx, -(G.top + G.bottom) / 2);

  const us = upperScreen(), ls = lowerScreen();

  // ── 下屏：失焦的延续 ──
  ctx.save();
  taperPath(ls.y0, ls.y1, ls.w0, ls.w1, ls.rTop, ls.rBot);
  ctx.clip();
  ctx.fillStyle = '#05070A'; ctx.fillRect(0, ls.y0, W, ls.y1 - ls.y0);

  if ((lowerMode === 'blur' || lowerMode === 'sharp') && video.readyState >= 2) {
    ctx.save();
    ctx.filter = lowerMode === 'blur' ? 'blur(30px)' : 'none';
    drawLowerContent(ls);
    ctx.restore();

    const g1 = ctx.createLinearGradient(0, ls.y0, 0, ls.y1);
    g1.addColorStop(0, 'rgba(4,6,10,0.62)');
    g1.addColorStop(0.35, 'rgba(4,6,10,0.40)');
    g1.addColorStop(1, 'rgba(4,6,10,0.54)');
    ctx.fillStyle = g1; ctx.fillRect(0, ls.y0, W, ls.y1 - ls.y0);

    const g3 = ctx.createLinearGradient(G.cx - ls.w1 / 2, 0, G.cx + ls.w1 / 2, 0);
    g3.addColorStop(0, 'rgba(4,6,10,0.6)');
    g3.addColorStop(0.16, 'rgba(4,6,10,0)');
    g3.addColorStop(0.84, 'rgba(4,6,10,0)');
    g3.addColorStop(1, 'rgba(4,6,10,0.6)');
    ctx.fillStyle = g3; ctx.fillRect(0, ls.y0, W, ls.y1 - ls.y0);
  }
  ctx.restore();

  // ── 上屏：视频 + 手机 UI ──
  ctx.save();
  taperPath(us.y0, us.y1, us.w0, us.w1, us.rTop, us.rBot);
  ctx.clip();
  ctx.fillStyle = '#0A0B0D'; ctx.fillRect(0, us.y0, W, us.y1 - us.y0);
  if (video.readyState >= 2) drawUpperContent(us);

  // 玻璃反光：屏幕左上斜下来的一道弱高光
  const gl = ctx.createLinearGradient(G.cx - us.w0 / 2, us.y0, G.cx + us.w0 / 2, us.y0 + 520);
  gl.addColorStop(0, 'rgba(255,255,255,0.14)');
  gl.addColorStop(0.35, 'rgba(255,255,255,0.02)');
  gl.addColorStop(0.55, 'rgba(255,255,255,0.07)');
  gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl;
  ctx.fillRect(0, us.y0, W, us.y1 - us.y0);

  drawStatusBar(us);
  drawPlayerBar(us);
  ctx.restore();

  // 屏内沿的一圈暗，把屏和线稿分开
  taperPath(us.y0, us.y1, us.w0, us.w1, us.rTop, us.rBot);
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.stroke();

  // ── 线稿机身压在最上 ──
  drawOutline();

  // 上半部底边投在下屏上的影（线稿里唯一一点"光"）
  ctx.save();
  taperPath(ls.y0, ls.y1, ls.w0, ls.w1, ls.rTop, ls.rBot);
  ctx.clip();
  const g2 = ctx.createLinearGradient(0, ls.y0 - 2, 0, ls.y0 + 46);
  g2.addColorStop(0, 'rgba(0,0,0,0.55)');
  g2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(G.cx - 500, ls.y0 - 2, 1000, 48);
  ctx.restore();

  ctx.restore();
}

// ── 播放 / 冻结 ─────────────────────────────────────────────
let raf = 0;
const loop = () => { draw(); raf = requestAnimationFrame(loop); };

function start() {
  if (freezeT != null) {
    video.pause();
    const after = () => {
      draw();
      let done = false;
      const finish = () => { if (done) return; done = true; draw(); window.__ready = true; };
      if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(finish);
      setTimeout(finish, 300);
    };
    if (Math.abs(video.currentTime - freezeT) < 0.01) after();
    else { video.addEventListener('seeked', after, { once: true }); video.currentTime = freezeT; }
  } else {
    video.play().catch(() => {});
    loop();
    window.__ready = true;
  }
}

video.addEventListener('loadeddata', start, { once: true });
if (video.readyState >= 2) start();

// ── 下屏模式开关 ────────────────────────────────────────────
document.querySelectorAll('#modes button').forEach(b => {
  if (b.dataset.mode === lowerMode) b.classList.add('on');
  b.onclick = () => {
    lowerMode = b.dataset.mode;
    document.querySelectorAll('#modes button').forEach(x => x.classList.toggle('on', x === b));
    if (freezeT != null) draw();
  };
});
