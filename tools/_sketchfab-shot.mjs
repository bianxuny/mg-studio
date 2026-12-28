// 临时：拖动 Sketchfab 查看器，抓多角度参考图
import puppeteer from 'puppeteer-core';
import { CHROME } from './lib/common.mjs';

const UID = 'f4a1eb6777ca49a99051c48ed9fda118';
const url = `https://sketchfab.com/models/${UID}/embed?autostart=1&preload=1&ui_controls=0&ui_infos=0&ui_watermark=0&ui_stop=0&ui_annotations=0&transparent=0&dnt=1`;

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'],
  protocolTimeout: 180000,
});
const page = await browser.newPage();
await page.setViewport({ width: 1100, height: 1100, deviceScaleFactor: 1 });
await page.goto(url, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise(r => setTimeout(r, 9000));

// hide the overlay chrome so only the model is captured
await page.addStyleTag({ content: `
  [class*="watermark"], [class*="attribution"], [class*="annotation"],
  [class*="notice"], [class*="toast"], [class*="logo"], [class*="bottom"] { display:none !important; }
` });

const CX = 550, CY = 520;
await page.screenshot({ path: '/tmp/phantom/v00.png' });
console.log('shot 00 (front)');

// orbit: press at the centre, drag right in steps
await page.mouse.move(CX, CY);
await page.mouse.down();
let x = CX;
for (let i = 1; i <= 9; i++) {
  x = CX + i * 90;
  await page.mouse.move(x, CY);
  await new Promise(r => setTimeout(r, 700));
  await page.screenshot({ path: `/tmp/phantom/v${String(i).padStart(2, '0')}.png` });
  console.log('shot', String(i).padStart(2, '0'));
}
await page.mouse.up();

// one looking down from above, to read the dome
await page.mouse.move(CX, CY);
await page.mouse.down();
await page.mouse.move(CX, CY - 150);
await page.mouse.up();
await new Promise(r => setTimeout(r, 900));
await page.screenshot({ path: '/tmp/phantom/above.png' });

await browser.close();
