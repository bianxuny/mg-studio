import puppeteer from 'puppeteer-core';
import { withServer } from './lib/common.mjs';
await withServer(async base => {
  const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('PAGEERR:', e.message, '\n', e.stack?.split('\n').slice(0,4).join('\n')));
  page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE:', m.text()); });
  await page.goto(`${base}/projects/38-mood-recognition-情绪遥测/?t=0`, { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 1500));
  console.log('ready?', await page.evaluate(() => window.sceneReady === true));
  await browser.close();
});
