import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://localhost:5173/projects/18-butterfly-garden/?t=0', { waitUntil: 'networkidle0' });
await p.waitForFunction('window.sceneReady === true', { timeout: 90000 });
const d = await p.evaluate(t => { window.renderAt(+t); return document.querySelector('canvas').toDataURL('image/png'); }, process.argv[2] || 0.5);
fs.writeFileSync('/tmp/p18/f.png', Buffer.from(d.split(',')[1], 'base64'));
await b.close();
