// 临时：全尺寸单帧 PNG → /tmp/c14-<t>.png   用法：node tools/_c14.mjs [--p 项目名] 1.2 4.5
import fs from 'node:fs';
import { withServer, withPage } from './lib/common.mjs';
let argv = process.argv.slice(2), proj = '14-braid-flow', tag = 'c14';
if (argv[0] === '--p') { proj = argv[1]; tag = 'p' + proj.slice(0, 2); argv = argv.slice(2); }
const times = argv.map(Number);
await withServer(base => withPage(`${base}/projects/${proj}/?t=0`, async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 60000 });
  for (const t of times) {
    const d = await page.evaluate(t => { window.renderAt(t); return document.querySelector('#mg-stage canvas').toDataURL('image/png'); }, t);
    fs.writeFileSync(`/tmp/${tag}-${t}.png`, Buffer.from(d.split(',')[1], 'base64'));
  }
}));
