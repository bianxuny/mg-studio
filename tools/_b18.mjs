import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const p = await b.newPage();
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://localhost:5173/projects/18-butterfly-garden/?t=0', { waitUntil: 'networkidle0' });
await p.waitForFunction('window.sceneReady === true', { timeout: 120000 });
const r = await p.evaluate(() => {
  const t0 = performance.now();
  for (let i = 0; i < 12; i++) window.renderAt(1 + i * 0.6);
  return (performance.now() - t0) / 12;
});
console.log('render ms/frame', r.toFixed(1));
await b.close();
