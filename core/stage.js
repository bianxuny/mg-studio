// 舞台：每个项目共用的页面外壳 —— 画布、画幅切换、幕跳转、GSDevTools、逐帧渲染、MP4 导出钩子
//
// 项目 main.js 只需：
//   mountStage({ ACTS, createState, buildTimeline, createScene, title });
// 约定：buildTimeline(S) → { tl, F }；createScene(canvas, S, F) → { render(t) }（可为 async）
// 可选 music(duration) → Promise<AudioBuffer>：导出时作为 AAC 音轨；页面上出现「▶ 带配乐播放」
import gsap from 'gsap';
import { GSDevTools } from 'gsap/GSDevTools';
import { exportMP4 } from './export.js';

gsap.registerPlugin(GSDevTools);

export const FORMATS = { card: [1080, 1244], wide: [1920, 1080], square: [1080, 1080], story: [1080, 1920], poster: [1080, 1350], hero: [1064, 766], stage: [880, 520], stage2x: [1760, 1040], watch: [792, 968], xhs: [1242, 1660], touchbar: [2170, 60], bar: [1920, 720] };

const CSS = `
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body { width: 100%; height: 100%; overflow: hidden; background: #F2F4F8; color: #343A3F; font-family: system-ui, -apple-system, "PingFang SC", sans-serif; }
#mg-top { position: fixed; top: 0; left: 0; right: 0; height: 44px; display: flex; gap: 10px; align-items: center; justify-content: center; font-size: 13px; padding: 0 16px; }
#mg-top select { padding: 5px 10px; border: 1px solid #4589FF; background: #fff; color: #0F62FE; border-radius: 6px; font-size: 13px; }
#mg-top span { color: #697077; }
#mg-stage { position: fixed; inset: 44px 0 64px 0; display: flex; align-items: center; justify-content: center; padding: 8px 16px; }
#mg-stage canvas { max-width: 100%; max-height: 100%; display: block; box-shadow: 0 1px 12px rgba(54,64,77,.12); }
#mg-devtools { position: fixed; left: 0; right: 0; bottom: 0; }`;

export async function mountStage({ ACTS, createState, buildTimeline, createScene, music = null, title = document.title, fonts = ['700 54px "IBM Plex Mono"'], format: defaultFormat = 'card' }) {
  const params = new URLSearchParams(location.search);
  const format = FORMATS[params.get('format')] ? params.get('format') : defaultFormat;
  const [W, H] = FORMATS[format];

  document.head.insertAdjacentHTML('beforeend', `<style>${CSS}</style>`);
  document.body.insertAdjacentHTML('beforeend', `
    <div id="mg-top">
      <span>幕</span><select id="mg-act"><option value="">全片</option></select>
      <span>画幅</span><select id="mg-format">${Object.entries(FORMATS).map(([k, [w, h]]) => `<option value="${k}">${k} ${w}×${h}</option>`).join('')}</select>
      <span>空格 播放/暂停</span>
      ${music ? '<button id="mg-music" style="padding:5px 12px;border:1px solid #4589FF;background:#fff;color:#0F62FE;border-radius:6px;font-size:13px;cursor:pointer">▶ 带配乐播放</button>' : ''}
    </div>
    <div id="mg-stage"><canvas></canvas></div>
    <div id="mg-devtools"></div>`);
  const canvas = document.querySelector('#mg-stage canvas');
  canvas.width = W; canvas.height = H;
  document.getElementById('mg-format').value = format;

  for (const f of fonts) await document.fonts.load(f);

  const S = createState();
  const { tl, F } = buildTimeline(S);
  const scene = await createScene(canvas, S, F);

  tl.eventCallback('onUpdate', () => scene.render(tl.time()));
  // 确定性渲染任意时刻（截图 / 导出视频都走这里）
  const renderAt = t => { tl.seek(t, false); scene.render(t); };
  const startAt = params.has('t') ? Number(params.get('t')) : 0;
  renderAt(startAt);

  GSDevTools.create({ animation: tl, globalSync: false, persist: false, paused: params.has('t'), loop: true, container: '#mg-devtools' });
  if (!params.has('t')) tl.play(startAt);

  const actSel = document.getElementById('mg-act'), names = Object.keys(ACTS);
  names.slice(0, -1).forEach(n => actSel.add(new Option(`${n} · ${ACTS[n]}s`, n)));
  actSel.onchange = () => (actSel.value ? tl.seek(ACTS[actSel.value]).play() : tl.play(0));
  document.getElementById('mg-format').onchange = e => { params.set('format', e.target.value); location.search = params; };
  document.addEventListener('keydown', e => { if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); tl.paused(!tl.paused()); } });

  const duration = Math.max(...Object.values(ACTS));
  let audioBuf = null;
  const getAudio = async () => (music ? (audioBuf ||= await music(duration)) : null);
  // 带配乐预览：从 0 开始，画面与声音同时起播（浏览器要求用户点击后才能出声）
  if (music) {
    let actx = null, src = null;
    document.getElementById('mg-music').onclick = async () => {
      const buf = await getAudio();
      actx ||= new AudioContext(); await actx.resume();
      src?.stop(); src = actx.createBufferSource(); src.buffer = buf; src.connect(actx.destination);
      tl.pause(); tl.seek(0); src.start(); tl.play(0);
    };
  }
  async function runExport(onProgress) {
    const was = tl.paused(); tl.pause();
    try { return await exportMP4(renderAt, canvas, { duration, onProgress, audio: await getAudio() }); }
    finally { renderAt(tl.time()); tl.paused(was); }
  }
  // 控制台：exportVideo() 直接下载；tools/export-video.mjs 调用 exportBase64()
  window.exportVideo = async () => {
    const { bytes } = await runExport(p => console.log(`导出 ${Math.round(p * 100)}%`));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
    a.download = `${title}-${format}.mp4`; a.click();
  };
  window.exportBase64 = async () => {
    const { bytes, codec } = await runExport();
    const b64 = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(',')[1]); fr.readAsDataURL(new Blob([bytes])); });
    return { b64, codec };
  };
  Object.assign(window, { renderAt, tl, S, mgMeta: { title, duration, format, W, H, acts: ACTS }, sceneReady: true });
}
