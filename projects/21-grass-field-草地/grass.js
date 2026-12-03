// 草地元素：一丛草 = 4–6 片叶，每片从根部锥形收到叶尖，按叶片排三档绿。
// 用法与 core/elements/tulip.js 一致：局部坐标向上为 -y，ground 是根部落点、L 是茎长（草为 0）。
// 每个变体只建一次 Path2D，800 丛草共用几十个变体，逐帧只做 fill。

const TONES = [
  ['#00814A', '#00A05C', '#12BC6E'],   // 0：常规
  ['#006F41', '#008F53', '#00A862'],   // 1：深一档（远处 / 阴面）
];

function lcg(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

// 一片叶：底宽 w、高 h、叶尖横移 lean、弯曲 bow
function blade(w, h, lean, bow) {
  const c1x = lean * 0.22 - bow, c1y = -h * 0.40;
  const c2x = lean * 0.72 - bow, c2y = -h * 0.78;
  return `M${-w / 2} 0` +
    `C${c1x - w * 0.34} ${c1y} ${c2x - w * 0.16} ${c2y} ${lean} ${-h}` +
    `C${c2x + w * 0.16} ${c2y} ${c1x + w * 0.34} ${c1y} ${w / 2} 0Z`;
}

const CACHE = new Map();

export function grassTuft(v, toneSel = 0) {
  const key = `${v}|${toneSel}`;
  if (CACHE.has(key)) return CACHE.get(key);

  const r = lcg(1337 + v * 7919);
  const n = 5 + Math.floor(r() * 3);              // 5–7 片叶
  const H = 13 + r() * 5;                         // 丛高（局部单位）
  const pal = TONES[toneSel % TONES.length];
  const parts = [];
  for (let i = 0; i < n; i++) {
    const fi = n === 1 ? 0 : i / (n - 1) - 0.5;
    const h = H * (0.70 + r() * 0.38) * (1 - Math.abs(fi) * 0.22);
    const lean = fi * H * (0.30 + r() * 0.32);    // 叶子基本直立，外侧几片才略微外倾
    const w = H * (0.085 + r() * 0.045);
    const bow = (r() - 0.5) * H * 0.20;
    const d = blade(w, h, lean, bow);
    parts.push({ d, fill: pal[i % 3], rank: i % 3, path: new Path2D(d) });
  }
  // 深色先画、浅色后画：浅色叶片压在上面，像从正面照过来
  parts.sort((a, b) => a.rank - b.rank);

  const out = { parts, ground: [0, 0], L: 0, H };
  CACHE.set(key, out);
  return out;
}
