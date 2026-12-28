// 截静态图：node projects/41-sticks3-stingray-透明核心/shots.mjs 4 14.5 17.8
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { withServer, CHROME, ROOT } from '../../tools/lib/common.mjs';

const times = process.argv.slice(2).map(Number).filter(Number.isFinite);
const TS = times.length ? times : [4, 14.5, 17.8];
const name = '41-sticks3-stingray-透明核心';
const outDir = path.join(ROOT, 'exports', name, 'stills');

await withServer(async base => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: true, protocolTimeout: 300000,
    args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1080, height: 1244, deviceScaleFactor: 1 });
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`[${m.type()}] ${m.text()}`); });
    await page.goto(`${base}/projects/${encodeURIComponent(name)}/?t=${TS[0]}`, { waitUntil: 'networkidle0', timeout: 120000 });
    await page.waitForFunction('window.sceneReady === true', { timeout: 120000 });
    const fs = await import('node:fs');
    fs.mkdirSync(outDir, { recursive: true });
    for (const t of TS) {
      const url = await page.evaluate(async tt => {
        window.renderAt(tt);
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        window.renderAt(tt);
        return document.querySelector('canvas').toDataURL('image/png');
      }, t);
      const f = path.join(outDir, `t${String(t).padStart(4, '0')}.png`);
      fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
      const sc = await page.evaluate(() => window.__screenCanvas?.toDataURL('image/png') || '');
      if (sc) fs.writeFileSync(path.join(outDir, `screen-t${String(t).padStart(4, '0')}.png`), Buffer.from(sc.split(',')[1], 'base64'));
      console.log('✓', path.relative(ROOT, f));
    }
    if (errs.length) console.warn('⚠️ 页面报错：\n  ' + [...new Set(errs)].slice(0, 12).join('\n  '));
  } finally { await browser.close(); }
});
