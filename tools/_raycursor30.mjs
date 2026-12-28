// 临时：截 30 鳐形光标演示页的四个状态（静止 / 移动 / 悬停蜷鳍 / 点击脉冲）
// 用法：node tools/_raycursor30.mjs
import fs from 'node:fs';
import path from 'node:path';
import { withServer, withPage, ROOT } from './lib/common.mjs';

const outDir = path.join(ROOT, 'exports', '30-dive-card-深潜小卡', 'preview');
fs.mkdirSync(outDir, { recursive: true });

await withServer(base => withPage(`${base}/projects/30-dive-card-深潜小卡/ray-cursor.html?paused=1`, async page => {
  await page.waitForFunction('window.cursorDemoReady === true', { timeout: 60000 });
  const el = await page.$('#c');
  const shot = async (name) => {
    const buf = await el.screenshot({ type: 'png' });
    const f = path.join(outDir, name);
    fs.writeFileSync(f, buf);
    console.log('✓', path.relative(ROOT, f));
  };

  // 1. 静止：指针停在下方空地，鱼慢速原地摆尾
  await page.evaluate(() => { __cursorDemo.setPointer(540, 860); __cursorDemo.step(1.0); });
  await shot('ray-cursor-1-idle.png');

  // 2. 移动：指针突然甩到左上方，鱼转身追过去，拖出磷光尾迹
  await page.evaluate(() => { __cursorDemo.setPointer(230, 380); __cursorDemo.step(0.22); });
  await shot('ray-cursor-2-move.png');

  // 3. 悬停：指针停在 02 格子中央，靠目标那侧的翼卷起来
  await page.evaluate(() => { __cursorDemo.setPointer(540, 690); __cursorDemo.step(0.9); });
  await shot('ray-cursor-3-hover.png');

  // 4. 点击：脉冲沿鳍条扫过 + 回声环 + 余辉
  await page.evaluate(() => { __cursorDemo.press(); __cursorDemo.step(0.16); });
  await shot('ray-cursor-4-press.png');

  const st = await page.evaluate(() => __cursorDemo.state());
  console.log('state:', JSON.stringify(st));
}, { viewport: { width: 1180, height: 1480 } }));
