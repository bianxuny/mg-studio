// ════════════════════════════════════════════════════════════════
//  41 · 透明 StickS3 × 遥测鳐
//  three.js 实时渲染：透明外壳 M5StickS3（写实材质 + 做旧四层），屏幕里跑 26 遥测鳐
//  window.renderAt(t) 纯函数；window.sceneReady 供截图脚本等待
// ════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createScreen26, SCREEN_W, SCREEN_H } from './screen26.js';
import { buildStickS3 } from './hardware.js';

const W = 1080, H = 1244;

const canvas = document.createElement('canvas');
canvas.width = W; canvas.height = H;
canvas.style.cssText = 'width:100vw;height:100vh;object-fit:contain;display:block;background:#dfe4ea';
document.body.style.margin = '0';
document.body.appendChild(canvas);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: false });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;

const scene = new THREE.Scene();
// 影棚底：柔和径向渐变
{
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(256, 210, 40, 256, 256, 390);
  gr.addColorStop(0, '#f7f9fb'); gr.addColorStop(0.55, '#e8edf3'); gr.addColorStop(1, '#cbd3dd');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  const bg = new THREE.CanvasTexture(c); bg.colorSpace = THREE.SRGBColorSpace;
  scene.background = bg;
}

// 环境反射（透明外壳的折射 / 金属高光）
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.9;

// 灯光：主光（左上暖白）+ 右侧冷补光 + 背后轮廓光
const key = new THREE.DirectionalLight(0xfff4e8, 2.5); key.position.set(-6, 8, 10); scene.add(key);
const fill = new THREE.DirectionalLight(0xbcd6ff, 1.2); fill.position.set(8, 2, 6); scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 2.0); rim.position.set(3, 6, -9); scene.add(rim);

const camera = new THREE.PerspectiveCamera(26, W / H, 0.1, 100);
camera.position.set(-0.25, 0.7, 15.2);
camera.lookAt(0, -0.02, 0);

// 屏幕画布 → CanvasTexture（270×480 = 135×240 @2x）
const screenCanvas = document.createElement('canvas');
screenCanvas.width = SCREEN_W; screenCanvas.height = SCREEN_H;
const screen26 = createScreen26(screenCanvas);
const screenTex = new THREE.CanvasTexture(screenCanvas);
screenTex.colorSpace = THREE.SRGBColorSpace;
screenTex.anisotropy = 8;
screenTex.generateMipmaps = false;
screenTex.minFilter = THREE.LinearFilter;

// 设备
const { root } = buildStickS3(screenTex);
const rig = new THREE.Group();
rig.add(root);
rig.position.set(0, 0.0, 0);
rig.rotation.set(-0.09, -0.4, 0.045);   // 正面 + 右侧（金属滚花电源键 / 绿灯）
scene.add(rig);

// 接触阴影（柔和椭圆）
{
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  gr.addColorStop(0, 'rgba(30,40,55,0.42)'); gr.addColorStop(0.5, 'rgba(30,40,55,0.16)'); gr.addColorStop(1, 'rgba(30,40,55,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4.8), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.set(-0.6, -3.45, 0.4); scene.add(sh);
}

function renderAt(t) {
  screen26.render(t);
  screenTex.needsUpdate = true;
  // 极轻的悬浮
  rig.position.y = Math.sin(t * 0.6) * 0.05;
  rig.rotation.y = -0.4 + Math.sin(t * 0.32) * 0.03;
  rig.rotation.x = -0.09 + Math.sin(t * 0.45 + 1.0) * 0.012;
  renderer.render(scene, camera);
}

window.renderAt = renderAt;
window.__screenCanvas = screenCanvas;
window.mgMeta = { W, H };
renderAt(Number(new URLSearchParams(location.search).get('t') || 14.5));
window.sceneReady = true;
