import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL0 = 'https://xhslink.com/o/7QuMFtHa7vh';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';

const b = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
const p = await b.newPage();
await p.setUserAgent(UA);
await p.setViewport({ width: 414, height: 896, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const seen = [];
p.on('response', r => { const u = r.url(); if (/note|explore|discovery|video/i.test(u)) seen.push(r.status() + ' ' + u.slice(0, 140)); });
try {
  await p.goto(URL0, { waitUntil: 'networkidle2', timeout: 45000 });
} catch (e) { console.log('[nav]', e.message); }
await new Promise(r => setTimeout(r, 3000));
console.log('final url:', p.url());
console.log('title:', await p.title());
console.log('--- responses ---');
for (const s of seen.slice(0, 25)) console.log(s);
const html = await p.content();
fs.writeFileSync('/tmp/xhs.html', html);
console.log('html bytes', html.length);
await p.screenshot({ path: '/tmp/xhs.png', fullPage: false });
const txt = await p.evaluate(() => document.body.innerText.slice(0, 1200));
console.log('--- text ---');
console.log(txt);
await b.close();
