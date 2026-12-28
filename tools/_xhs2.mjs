import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL0 = 'https://xhslink.com/o/7QuMFtHa7vh';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage();
await p.setUserAgent(UA);
await p.setViewport({ width: 414, height: 896, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await p.goto(URL0, { waitUntil: 'networkidle2', timeout: 45000 });
await new Promise(r => setTimeout(r, 3500));
console.log('url:', p.url());

const info = await p.evaluate(() => {
  const v = [...document.querySelectorAll('video')].map(e => ({
    src: e.currentSrc || e.src, dur: e.duration, w: e.videoWidth, h: e.videoHeight,
    paused: e.paused, rect: (r => [r.x|0, r.y|0, r.width|0, r.height|0])(e.getBoundingClientRect()),
  }));
  return { n: v.length, v };
});
console.log(JSON.stringify(info, null, 1));

if (info.n) {
  await p.evaluate(() => { const e = document.querySelector('video'); e.muted = true; e.play().catch(() => {}); });
  await new Promise(r => setTimeout(r, 1200));
  const dur = await p.evaluate(() => document.querySelector('video').duration);
  console.log('duration', dur);
  for (let k = 0; k < 8; k++) {
    const t = dur ? (dur * (k + 0.5)) / 8 : k;
    await p.evaluate(t => { const e = document.querySelector('video'); if (isFinite(t)) e.currentTime = t; }, t);
    await new Promise(r => setTimeout(r, 700));
    await p.screenshot({ path: `/tmp/xhs-f${k}.png`, clip: { x: 0, y: 0, width: 414, height: 440 } });
    console.log('frame', k, 't=', t.toFixed(2));
  }
}
await b.close();
