// 临时调试：打印页面报错
import { withServer, withPage } from './lib/common.mjs';
const proj = encodeURI('projects/23-phantom-mask-歌剧魅影/');
await withServer(base => withPage(base + '/' + proj, async page => {
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  page.on('console', m => console.log('[console]', m.type(), m.text()));
  await new Promise(r => setTimeout(r, 2500));
  console.log('ready?', await page.evaluate(() => window.sceneReady));
}, { viewport: { width: 1200, height: 1500 } }));
