// 临时：半折叠展示态截图  用法：node tools/_duo.mjs
import fs from 'node:fs';
import { withServer, withPage } from './lib/common.mjs';

const jobs = [
  ['1.2', 'blur'], ['3.4', 'blur'], ['4.8', 'blur'], ['4.8', 'sharp'], ['4.8', 'off'],
];
await withServer(async base => {
  for (const [t, lower] of jobs) {
    await withPage(`${base}/projects/15-chain-flow/duo-preview.html?t=${t}&lower=${lower}`, async page => {
      await page.waitForFunction('window.__ready === true', { timeout: 60000 });
      await new Promise(r => setTimeout(r, 300));
      const d = await page.evaluate(() => document.getElementById('duo').toDataURL('image/png'));
      fs.writeFileSync(`/tmp/duo-${t}-${lower}.png`, Buffer.from(d.split(',')[1], 'base64'));
    }, { viewport: { width: 1000, height: 1300 } });
  }
});
console.log('ok');
