// 导出 MP4：逐帧确定性渲染 → WebCodecs H.264 → MP4，自动编号不覆盖旧版本
// 用法：pnpm export --project 01-digital-sea [--format card|wide|square|story]
import fs from 'node:fs';
import path from 'node:path';
import { args, projectDir, withServer, withPage, ROOT } from './lib/common.mjs';

const a = args(); const name = a.project; projectDir(name);
const format = a.format || 'card';

await withServer(base => withPage(`${base}/projects/${name}/?t=0&format=${format}`, async page => {
  await page.waitForFunction('window.sceneReady === true', { timeout: 60000 });
  const meta = await page.evaluate(() => window.mgMeta);
  const dir = path.join(ROOT, 'exports', name);
  fs.mkdirSync(dir, { recursive: true });
  const stem = `${meta.title}-${format}-${meta.W}x${meta.H}-${meta.duration}s`;
  let v = 1; while (fs.existsSync(path.join(dir, `${stem}-v${v}.mp4`))) v++;
  const out = path.join(dir, `${stem}-v${v}.mp4`);
  const t0 = Date.now();
  const { b64, codec } = await page.evaluate(() => window.exportBase64());
  fs.writeFileSync(out, Buffer.from(b64, 'base64'));
  console.log(`✓ ${path.relative(ROOT, out)}\n  ${(fs.statSync(out).size / 1e6).toFixed(1)} MB · ${codec} · 60fps · ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log(`  验证：pnpm sheet "${path.relative(ROOT, out)}" --every 1`);
}));
