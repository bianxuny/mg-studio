import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL0 = process.argv[2];
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setUserAgent(UA);
await p.setViewport({ width: 414, height: 896, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
try { await p.goto(URL0, { waitUntil: 'networkidle2', timeout: 45000 }); } catch (e) { console.log('[nav]', e.message); }
await new Promise(r => setTimeout(r, 4000));
console.log('url:', p.url().slice(0, 120));
console.log('title:', await p.title());
await p.screenshot({ path: '/tmp/xhs2.png' });
const txt = await p.evaluate(() => document.body.innerText.slice(0, 900));
console.log('--- text ---'); console.log(txt);
const imgs = await p.evaluate(() => [...document.querySelectorAll('img')]
  .map(e => e.currentSrc || e.src).filter(u => u && !/avatar|emoji|fe-static/i.test(u)).slice(0, 10));
console.log('--- imgs ---'); console.log(imgs.join('\n'));
await b.close();
