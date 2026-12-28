import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL0 = 'https://xhslink.com/o/7QuMFtHa7vh';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setUserAgent(UA);
await p.setViewport({ width: 414, height: 896, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await p.goto(URL0, { waitUntil: 'domcontentloaded', timeout: 45000 });
await new Promise(r => setTimeout(r, 5000));
console.log('url:', p.url().slice(0, 160));
const meta = await p.evaluate(() => {
  const g = s => document.querySelector(s)?.getAttribute('content') || null;
  const imgs = [...document.querySelectorAll('img')]
    .map(e => e.currentSrc || e.src).filter(u => u && !/avatar|emoji/i.test(u)).slice(0, 12);
  return { og: g('meta[property="og:image"]'), title: g('meta[property="og:title"]'), imgs };
});
console.log(JSON.stringify(meta, null, 1));
if (meta.og) {
  const r = await fetch(meta.og);
  const buf = Buffer.from(await r.arrayBuffer());
  fs.writeFileSync('/tmp/xhs-cover.jpg', buf);
  console.log('cover saved', buf.length, 'bytes');
}
await b.close();
