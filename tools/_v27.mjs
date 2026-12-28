import fs from 'node:fs';
import { withServer, withPage } from './lib/common.mjs';

const proj = 'projects/27-cancer-bloom-' + encodeURIComponent('癌症');
const TIMES = [1.2, 3.5, 5.5, 7.2, 9.8, 12.2, 13.8];
const errs = [];

const files = await withServer(async (base) => {
  const out = [];
  for (const t of TIMES) {
    const f = `/tmp/v27-${t}.png`;
    await withPage(`${base}/${proj}/?t=${t}&noclock`, async (page) => {
      page.on('pageerror', (e) => errs.push(`t=${t}: ${e.message}`));
      page.on('console', (m) => {
        const s = m.text();
        if (s.startsWith('[') || m.type() === 'error') console.log('  log', s);
      });
      await new Promise((r) => setTimeout(r, 900));
      await page.screenshot({ path: f, type: 'png' });
    }, { viewport: { width: 760, height: 900 } });
    out.push(f);
  }
  return out;
});

if (errs.length) { console.log('ERRORS:'); errs.forEach((e) => console.log(' ', e)); }
else console.log('no page errors ·', files.join(' '));
