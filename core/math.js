// 数学与缓动工具 —— 全部是纯函数，保证 render(t) 可复现（禁止在渲染中用 Math.random / Date.now）

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

// 可复现随机数（mulberry32）：同一个 seed 永远得到同一串数
export function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// 正态分布（传入 rng 函数本身，不是数值）
export const gauss = r => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(TAU * r());

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const seg = (t, a, b) => clamp((t - a) / (b - a));   // t 在 [a,b] 里的进度 0–1

// 缓动（与 GSAP 同名曲线一致，用于逐颗粒子/逐朵花等「GSAP 不方便管」的错落动画）
export const ss = x => x * x * (3 - 2 * x);                                          // smoothstep
export const inOut = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);   // power2.inOut
export const outCubic = x => 1 - Math.pow(1 - x, 3);
export const inCubic = x => x * x * x;
export const outExpo = x => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
export const backOut = (x, s = 1.4) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2));

export const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
