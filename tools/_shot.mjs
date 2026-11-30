// 临时：整页截图（静态确认页用）  用法：node tools/_shot.mjs <urlPath> <out.png> [宽度]
import fs from 'node:fs';
import { withServer, withPage } from './lib/common.mjs';
const [url, out, w] = process.argv.slice(2);
await withServer(base => withPage(base + url, async page => {
  await page.setViewport({ width: +(w || 1200), height: 1000, deviceScaleFactor: 2 });
  await new Promise(r => setTimeout(r, 1200));
  const buf = await page.screenshot({ fullPage: true });
  fs.writeFileSync(out, buf);
}, { viewport: { width: +(w || 1200), height: 1000 } }));
