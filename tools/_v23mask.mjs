// 临时：把建模的面具按几个角度渲染出来看
// 第一个视角是正面正交（不做等距投影），用来和参考截图直接比对形状
import fs from 'node:fs';
import { withServer, withPage } from './lib/common.mjs';
const proj = encodeURI('projects/23-phantom-mask-歌剧魅影/');
const views = [
  ['ortho', [0, 0, 0], 120, true],
  ['front', [0, 0, 0], 52, false],
  ['q34',   [-8, 30, 0], 52, false],
  ['side',  [-4, 82, 0], 52, false],
];
await withServer(base => withPage(base + '/' + proj, async page => {
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  for (const [name, rot, sc, ortho] of views) {
    const d = await page.evaluate(async ([rot, sc, ortho]) => {
      const M = await import('/projects/23-phantom-mask-歌剧魅影/mesh.js');
      const G = await import('/projects/23-phantom-mask-歌剧魅影/maskgeo.js');
      const { createIso, drawIsoGrid } = await import('/core/iso.js');
      const { PALETTE } = await import('/core/palette.js');
      const cv = document.querySelector('#mg-stage canvas');
      const c = cv.getContext('2d');
      const W = cv.width, H = cv.height;
      const real = createIso(W, H, { originX: 0.5, originY: 0.7 });
      // face-on: drop the iso projection so the silhouette can be compared to the reference
      const K = 300;
      const iso = ortho ? (X, Y, Z) => [W / 2 + X * K, H * 0.52 - Y * K, Z] : real.iso;
      const u = real.u;
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
      c.fillStyle = PALETTE.white; c.fillRect(0, 0, W, H);
      if (!ortho) drawIsoGrid(c, real.iso, u, { extent: 84, color: PALETTE.grid });
      const mesh = G.buildMask();
      const info = M.drawMesh(c, mesh, {
        iso, pos: ortho ? [0, 0, 0] : [0, 46, 0], scale: ortho ? 1 : sc,
        rot: rot.map(d => d * Math.PI / 180),
        tone: ['#FFFFFF', '#FDFAF2', '#F8F1E2', '#F0E6D0', '#E4D5B8', '#D2BE99'],
        outline: '#B4A98B',
      });
      return { png: cv.toDataURL('image/png'), info };
    }, [rot, sc, ortho]);
    fs.writeFileSync(`/tmp/mask-${name}.png`, Buffer.from(d.png.split(',')[1], 'base64'));
    console.log(name, '·', d.info.faces, 'faces drawn');
  }
}, { viewport: { width: 1200, height: 1500 } }));
