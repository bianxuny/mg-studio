// 面具 · 网格管线测试页
// 载入任意 .glb / .obj（或内置占位球体），用 mesh.js 的平涂光栅画在等距地面上。
import { parseOBJ, parseGLB, drawMesh, normalize } from './mesh.js';
import { buildMask } from './maskgeo.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE } from '../../core/palette.js';

const W = 1080, H = 1244;
const cv = document.querySelector('#stage');
cv.width = W; cv.height = H;
const ctx = cv.getContext('2d');
const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });

const RAMPS = {
  3: ['#FFFFFF', '#F7F0DE', '#E4D8BA'],
  5: ['#FFFFFF', '#FCF9EF', '#F5EEDC', '#EBE1C6', '#DCCEAE'],
  7: ['#FFFFFF', '#FDFBF4', '#F9F4E6', '#F2EAD4', '#E8DCC0', '#DCCDA9', '#CDBC92'],
};

const S = {
  rot: [18, 30, 0], scale: 40, height: 52, tones: 5, outline: true,
  mesh: null, label: '占位网格', spin: false,
};

// -- 占位球体：经纬球，绕序朝外 -------------------------------------------
function sphere(nu = 40, nv = 26) {
  const pos = [], idx = [];
  for (let j = 0; j <= nv; j++) {
    const phi = (j / nv) * Math.PI, sp = Math.sin(phi), cp = Math.cos(phi);
    for (let i = 0; i <= nu; i++) {
      const th = (i / nu) * Math.PI * 2;
      pos.push(sp * Math.cos(th), cp, sp * Math.sin(th));
    }
  }
  const at = (i, j) => j * (nu + 1) + i;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
    idx.push(a, d, b, b, d, c);
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

// -- 渲染 ------------------------------------------------------------------
let lastMs = 0, info = { verts: 0, faces: 0 };

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = PALETTE.white; ctx.fillRect(0, 0, W, H);
  drawIsoGrid(ctx, iso, u, { extent: 84, color: PALETTE.grid });

  if (S.mesh) {
    const t0 = performance.now();
    info = drawMesh(ctx, S.mesh, {
      iso,
      pos: [0, S.height, 0],
      scale: S.scale,
      rot: S.rot.map(d => d * Math.PI / 180),
      tone: RAMPS[S.tones],
      outline: S.outline ? '#B4A98B' : null,
    });
    lastMs = performance.now() - t0;
  }
  hud();
}

function hud() {
  document.getElementById('hud').innerHTML =
    `顶点 <b>${info.verts.toLocaleString()}</b><br>` +
    `面 <b>${info.faces.toLocaleString()}</b>（剔背后）<br>` +
    `绘制 <b>${lastMs.toFixed(2)}</b> ms`;
  document.getElementById('src').textContent = S.label;
}

// -- 控件 ------------------------------------------------------------------
const bind = (id, fn, fmt) => {
  const el = document.getElementById(id), out = document.getElementById(id + 'v');
  const upd = () => { fn(+el.value); if (out) out.textContent = fmt(+el.value); render(); };
  el.addEventListener('input', upd); upd();
};

bind('rx', v => S.rot[0] = v, v => v + '°');
bind('ry', v => S.rot[1] = v, v => v + '°');
bind('rz', v => S.rot[2] = v, v => v + '°');
bind('sc', v => S.scale = v, v => v);
bind('hi', v => S.height = v, v => v);

document.getElementById('tones').addEventListener('change', e => { S.tones = +e.target.value; render(); });
document.getElementById('outline').addEventListener('change', e => { S.outline = e.target.value === '1'; render(); });
document.getElementById('spin').addEventListener('change', e => { S.spin = e.target.value === '1'; });

// -- 载入 ------------------------------------------------------------------
function useMesh(mesh, label) {
  S.mesh = normalize(mesh);
  S.label = label;
  const b = S.mesh.size.map(v => Math.round(v * 10) / 10);
  document.getElementById('note').textContent = `已载入 · 原始尺寸 ${b.join(' × ')}`;
  render();
}

async function loadFile(file) {
  const name = file.name;
  const buf = await file.arrayBuffer();
  try {
    const mesh = /\.glb$/i.test(name) ? parseGLB(buf) : parseOBJ(new TextDecoder().decode(buf));
    if (!mesh.idx.length) throw new Error('没有面');
    useMesh(mesh, `${name} · ${mesh.idx.length / 3} 面`);
  } catch (err) {
    document.getElementById('note').textContent = `读不了 ${name}：${err.message}`;
  }
}

document.getElementById('pick').onclick = () => document.getElementById('file').click();
document.getElementById('file').onchange = e => e.target.files[0] && loadFile(e.target.files[0]);

const drop = document.getElementById('drop');
addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('on'); });
addEventListener('dragleave', e => { if (e.relatedTarget === null) drop.classList.remove('on'); });
addEventListener('drop', e => {
  e.preventDefault(); drop.classList.remove('on');
  const f = e.dataTransfer.files[0]; if (f) loadFile(f);
});

// 自转
let raf = 0, prev = 0;
function tick(now) {
  raf = requestAnimationFrame(tick);
  if (!S.spin) { prev = now; return; }
  const dt = prev ? (now - prev) / 1000 : 0; prev = now;
  S.rot[1] = ((S.rot[1] + dt * 24 + 180) % 360) - 180;
  document.getElementById('ry').value = Math.round(S.rot[1]);
  document.getElementById('ryv').textContent = Math.round(S.rot[1]) + '°';
  render();
}
requestAnimationFrame(tick);

// -- 启动：有模型就用模型，没有就占位球 ------------------------------------
(async () => {
  for (const f of ['./assets/phantom.glb', './assets/phantom.obj']) {
    try {
      const r = await fetch(f);
      if (!r.ok) continue;
      const mesh = /\.glb$/i.test(f) ? parseGLB(await r.arrayBuffer()) : parseOBJ(await r.text());
      useMesh(mesh, `${f.split('/').pop()} · ${mesh.idx.length / 3} 面`);
      return;
    } catch {}
  }
  // nothing downloaded yet: show the modelled shell built from the reference views
  const built = buildMask();
  useMesh(built, `建模面具 · ${built.idx.length / 3} 面`);
})();
