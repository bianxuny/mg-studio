// 方案 B 预览自检：抓几帧 + 与 hero 同时刻叠图核对姿态
import fs from 'node:fs';
import os from 'node:os';
import nodePath from 'node:path';
const TMP = nodePath.join(os.tmpdir(), 'md35'); fs.mkdirSync(TMP, { recursive: true });
import { withServer, withPage } from './lib/common.mjs';
const NAME = '35-protein-hero-蛋白丝带';
await withServer(base => withPage(`${base}/projects/${encodeURIComponent(NAME)}/md-preview.html?t=0`, async page => {
  await page.waitForFunction('window.__ready === true', { timeout: 120000 });
  const out = await page.evaluate(async () => {
    const md = document.getElementById('md'), ours = document.getElementById('ours');
    const sheet = document.createElement('canvas'); sheet.width = 1064; sheet.height = 766 * 1.5;
    const x = sheet.getContext('2d');
    const ts = [0, 2.5, 5, 7.5];
    ts.forEach((t, i) => { window.__frame(t); x.drawImage(md, (i % 2) * 532, Math.floor(i / 2) * 383, 532, 383); x.fillStyle = '#ff0'; x.font = '14px monospace'; x.fillText(`t=${t}`, (i % 2) * 532 + 6, Math.floor(i / 2) * 383 + 16); });
    // 对位：spin 模式 t=4 的原子云 vs hero 第 4 s
    document.getElementById('spin').click();
    window.__frame(4);
    x.drawImage(md, 0, 766, 532, 383);
    x.drawImage(ours, 532, 766, 532, 383);
    x.globalAlpha = 0.5; x.drawImage(md, 532, 766, 532, 383); x.globalAlpha = 1;
    x.fillStyle = '#ff0'; x.fillText('spin t=4 原子云', 6, 782); x.fillText('hero t=4 + 原子云 50% 叠图', 538, 782);
    document.getElementById('spin').click();
    window.__frame(2.5);
    return { sheet: sheet.toDataURL('image/png'), full: md.toDataURL('image/png') };
  });
  fs.writeFileSync(nodePath.join(TMP, 'mdb-sheet.png'), Buffer.from(out.sheet.split(',')[1], 'base64'));
  fs.writeFileSync(nodePath.join(TMP, 'mdb-full.png'), Buffer.from(out.full.split(',')[1], 'base64'));
}, { viewport: { width: 1200, height: 900 } }));
