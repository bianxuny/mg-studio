// 临时调试：按给定姿态渲染潜水员（单张） 用法：node tools/_dbg36.mjs <out.png> '<json pose>'
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const [out, json] = process.argv.slice(2);
const pose = JSON.parse(json || '{}');
const outDir = path.join(ROOT, 'exports', '36-diver-shark-与鲨共舞', 'preview');

await withServer(base => withPage(`${base}/projects/36-diver-shark-与鲨共舞/preview.html`, async page => {
  await page.waitForFunction('window.previewReady === true', { timeout: 60000 });
  const d = await page.evaluate(async (pose) => {
    const D = await import('/projects/36-diver-shark-与鲨共舞/diver.js');
    const diver = D.createDiver(D.DIVER);
    const c = document.createElement('canvas'); c.width = 1080; c.height = 640;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    const u = pose.zoom || 14;
    const iso = (X, Y, Z) => [c.width / 2 + (X - Z) * 0.866 * u, c.height / 2 + ((X + Z) * 0.5 - Y) * u, X + Z];
    const place = D.diverPlace(iso, { x: 0, z: 0, alt: 0, yaw: pose.yaw ?? -0.3, pitch: pose.pitch ?? 0.32, roll: pose.roll ?? -0.3 });
    D.drawDiver(ctx, diver, {
      place, kick: pose.kick ?? 0.6, kickAmp: pose.kickAmp ?? 0.3, headPitch: pose.headPitch ?? 0.7,
      wave: 0.8,
      armL: pose.armL || { swing: -1.25, lift: -0.05, swing2: -1.3, lift2: 0.02 },
      armR: pose.armR || { swing: -1.18, lift: -0.04, swing2: -1.24, lift2: 0 },
    }, u);
    return c.toDataURL('image/png');
  }, pose);
  fs.writeFileSync(path.join(outDir, out), Buffer.from(d.split(',')[1], 'base64'));
  console.log('✓', out);
}, { viewport: { width: 1200, height: 900 } }));
