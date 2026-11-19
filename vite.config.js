import { defineConfig } from 'vite';
import { readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

// 每个 projects/<名字>/index.html 都是一个独立页面：http://localhost:5173/projects/<名字>/
const input = {};
for (const dir of ['projects', 'projects/_archive']) {
  for (const name of readdirSync(dir)) {
    const html = resolve(dir, name, 'index.html');
    if (existsSync(html)) input[`${dir.replace('projects', '').replace('/', '')}${name}`] = html;
  }
}

export default defineConfig({
  server: { port: 5173, open: false },
  build: { rollupOptions: { input } },
});
