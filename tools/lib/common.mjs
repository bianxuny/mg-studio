// 工具共用：找到 / 启动 dev server，启动无头 Chrome，带上项目参数
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { existsSync } from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '../..');
export const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// 解析 `--key value` 与位置参数
export function args(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) { const k = argv[i].slice(2); const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; out[k] = v; }
    else out._.push(argv[i]);
  }
  return out;
}

export function projectDir(name) {
  const dir = path.join(ROOT, 'projects', name);
  if (!name || !existsSync(path.join(dir, 'index.html'))) {
    throw new Error(`找不到项目 "${name}"。用法：--project <projects/ 下的文件夹名>`);
  }
  return dir;
}

// 已有 dev server（5173）就复用，否则临时起一个，用完关闭
export async function withServer(fn) {
  try {
    const r = await fetch('http://localhost:5173/', { signal: AbortSignal.timeout(1500) });
    if (r.ok) return await fn('http://localhost:5173');
  } catch {}
  const server = await createServer({ root: ROOT, configFile: path.join(ROOT, 'vite.config.js'), server: { port: 5199, strictPort: false }, logLevel: 'error' });
  await server.listen();
  const url = server.resolvedUrls.local[0].replace(/\/$/, '');
  try { return await fn(url); } finally { await server.close(); }
}

export async function withPage(url, fn, { viewport = { width: 1200, height: 900 } } = {}) {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, protocolTimeout: 900000 });
  try {
    const page = await browser.newPage(); await page.setViewport(viewport);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => m.type() === 'error' && !m.text().includes('404') && errors.push(m.text()));
    await page.goto(url, { waitUntil: 'networkidle0' });
    const res = await fn(page);
    if (errors.length) console.warn('⚠️ 页面报错：\n  ' + errors.join('\n  '));
    return res;
  } finally { await browser.close(); }
}

export const save = (file, dataUrl) => import('node:fs').then(fs => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64')); });
