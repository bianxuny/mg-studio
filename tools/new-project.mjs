// 新建动画项目：从 projects/_template 复制
// 用法：pnpm new <文件夹名> [--title "中文标题"]
import fs from 'node:fs';
import path from 'node:path';
import { args, ROOT } from './lib/common.mjs';

const a = args(); const name = a._[0];
if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new Error('用法：pnpm new <文件夹名，小写英文和连字符> [--title "中文标题"]');
const title = typeof a.title === 'string' ? a.title : name;
const src = path.join(ROOT, 'projects', '_template'), dst = path.join(ROOT, 'projects', name);
if (fs.existsSync(dst)) throw new Error(`projects/${name} 已存在`);

fs.cpSync(src, dst, { recursive: true });
for (const f of ['index.html', 'main.js', 'README.md']) {
  const p = path.join(dst, f); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replaceAll('__TITLE__', title));
}
for (const d of ['source', 'assets']) fs.mkdirSync(path.join(dst, d), { recursive: true });
fs.mkdirSync(path.join(ROOT, 'exports', name), { recursive: true });

console.log(`✓ projects/${name}  「${title}」
  预览：pnpm dev → http://localhost:5173/projects/${name}/
  简报：projects/${name}/README.md
  节奏：projects/${name}/timeline.js   画面：projects/${name}/scene.js`);
