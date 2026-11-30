// 新建动画项目：从 projects/_template 复制，自动加两位编号前缀（按创作顺序排列）
// 文件夹名 = 编号-英文短名-中文标题
// 用法：pnpm new <英文短名> [--title "中文标题"]     例：pnpm new step-lookback --title "一步一回首" → projects/03-step-lookback-一步一回首
import fs from 'node:fs';
import path from 'node:path';
import { args, ROOT } from './lib/common.mjs';

const a = args(); const short = a._[0];
if (!short || !/^[a-z][a-z0-9-]*$/.test(short)) throw new Error('用法：pnpm new <英文短名，小写英文和连字符> [--title "中文标题"]');
const used = fs.readdirSync(path.join(ROOT, 'projects')).map(d => d.match(/^(\d{2})-/)?.[1]).filter(Boolean).map(Number);
const num = String((used.length ? Math.max(...used) : 0) + 1).padStart(2, '0');
const title = typeof a.title === 'string' ? a.title : short;
// 标题里不能出现路径分隔符
const name = `${num}-${short}${title && title !== short ? `-${title.replace(/[/\\:]/g, '-')}` : ''}`;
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
