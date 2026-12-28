// 临时：截纸杯样机画布  用法：node tools/_cups28.mjs <out.png>
import fs from 'node:fs';
import { withServer, withPage } from './lib/common.mjs';
const [out] = process.argv.slice(2);
await withServer(base => withPage(base + '/projects/28-stingray-loop-深海巡游/cups.html', async page => {
  await page.setViewport({ width: 1500, height: 1900, deviceScaleFactor: 1 });
  await page.waitForFunction('window.__done === true', { timeout: 60000 });
  const el = await page.$('#c');
  fs.writeFileSync(out, await el.screenshot());
}, { viewport: { width: 1500, height: 1900 } }));
console.log('✓', out);
