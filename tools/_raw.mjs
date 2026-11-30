// 临时：把视频按 1:1 抓一帧，确认条纹是不是视频本身带的  用法：node tools/_raw.mjs 4.8
import fs from 'node:fs';
import { withServer, withPage } from './lib/common.mjs';

const t = process.argv[2] || '4.8';
await withServer(async base => {
  await withPage(`${base}/projects/15-chain-flow/duo-preview.html?t=${t}`, async page => {
    await page.waitForFunction('window.__ready === true', { timeout: 60000 });
    const d = await page.evaluate(() => {
      const v = document.querySelector('video');
      const c = document.createElement('canvas');
      c.width = v.videoWidth; c.height = v.videoHeight;
      const x = c.getContext('2d');
      x.drawImage(v, 0, 0);
      return c.toDataURL('image/png');
    });
    fs.writeFileSync(`/tmp/raw-${t}.png`, Buffer.from(d.split(',')[1], 'base64'));
  });
});
console.log('ok');
