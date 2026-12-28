// 临时：用合成网格测 23 号的 mesh 管线（解析 / 投影 / 剔除 / 排序 / 量化 / 轮廓）
import fs from 'node:fs';
import { withServer, withPage } from './lib/common.mjs';
const proj = encodeURI('projects/23-phantom-mask-歌剧魅影/');
await withServer(base => withPage(base + '/' + proj, async page => {
  const out = await page.evaluate(async () => {
    const M = await import('/projects/23-phantom-mask-歌剧魅影/mesh.js');
    const { createIso, drawIsoGrid } = await import('/core/iso.js');
    const { PALETTE } = await import('/core/palette.js');

    // 经纬球，绕序统一朝外
    const NU = 40, NV = 26;
    const pos = [], idx = [];
    for (let j = 0; j <= NV; j++) {
      const phi = (j / NV) * Math.PI;
      for (let i = 0; i <= NU; i++) {
        const th = (i / NU) * Math.PI * 2;
        pos.push(Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th));
      }
    }
    const at = (i, j) => j * (NU + 1) + i;
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      idx.push(a, d, b, b, d, c);
    }
    const mesh = { pos: new Float32Array(pos), idx: new Uint32Array(idx) };

    // OBJ 往返解析
    const obj = `v ${0} ${0} ${0}\n` + Array.from({ length: pos.length / 3 }, (_, k) => `v ${pos[k*3]} ${pos[k*3+1]} ${pos[k*3+2]}`).join('\n')
      + '\n' + (() => { const f = []; for (let k = 0; k < idx.length; k += 3) f.push(`f ${idx[k]+1} ${idx[k+1]+1} ${idx[k+2]+1}`); return f.join('\n'); })();
    const back = M.parseOBJ(obj);

    const cv = document.querySelector('#mg-stage canvas');
    const c = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });

    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
    c.fillStyle = PALETTE.white; c.fillRect(0, 0, W, H);
    drawIsoGrid(c, iso, u, { extent: 84, color: PALETTE.grid });

    // 统计投影后的离群点，确认几何本身没问题
    const info = M.drawMesh(c, mesh, { iso, pos: [0, 46, 0], scale: 30, rot: [0.25, 0.6, 0] });

    return { png: cv.toDataURL('image/png'), info,
      objV: back.pos.length / 3, objF: back.idx.length / 3, srcF: idx.length / 3 };
  });
  fs.writeFileSync('/tmp/mesh-test.png', Buffer.from(out.png.split(',')[1], 'base64'));
  console.log('OBJ round-trip:', out.objV, 'verts /', out.objF, 'faces  (source', out.srcF, 'faces)');
  console.log('drawMesh:', out.info.faces, 'faces kept of', out.srcF);
}, { viewport: { width: 1200, height: 1500 } }));
