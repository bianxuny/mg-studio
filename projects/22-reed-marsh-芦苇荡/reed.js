// 芦苇元素（金秋版）：一丛 = 2–3 根细秆，秆顶一穗只朝一侧的羽状花穗（主体），秆上 1–2 片叶。
// 配色取实物秋态：秆与叶是深金褐，花穗接近白色（只在穗轴保留一点金）。
// 羽枝密集（每穗 20 根），长短不一，没有「越靠穗尖越短」的规则。
// 为了性能，同一丛里同色同粗细的笔画合并成一个 Path2D，一丛只要几次 stroke。
// 用法与 core/elements/tulip.js 一致：局部坐标向上为 -y，ground 是根部落点。

// IBM Carbon yellow：80 / 70 做秆叶，60 做穗轴；羽枝走 Carbon 的中性/暖白
const STEM = ['#684E00', '#8E6A00'];
const LEAF = ['#684E00', '#8E6A00'];
const SPINE = '#B28600';                       // yellow 60
const BARB = ['#FFFFFF', '#FCF4D6', '#F8E6A0'];  // 白 / yellow 10 / yellow 20

function lcg(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

const CACHE = new Map();

export function reedClump(v, toneSel = 0) {
  const key = `${v}|${toneSel}`;
  if (CACHE.has(key)) return CACHE.get(key);

  const r = lcg(4099 + v * 7919);
  const n = 2 + Math.floor(r() * 2);            // 2–3 根秆
  const H = 26 + r() * 10;                      // 丛高（局部单位）

  const batches = new Map();
  const add = (d, stroke, width) => {
    const w = Math.round(width * 20) / 20;
    const k2 = `${stroke}|${w}`;
    let b = batches.get(k2);
    if (!b) { b = { stroke, width: w, path: new Path2D() }; batches.set(k2, b); }
    b.path.addPath(new Path2D(d));
  };

  for (let i = 0; i < n; i++) {
    const fi = n === 1 ? 0 : i / (n - 1) - 0.5;
    const h = H * (0.72 + r() * 0.33);
    const bx = fi * H * 0.20 + (r() - 0.5) * H * 0.08;
    const lean = (r() - 0.5) * H * 0.42 + fi * H * 0.14;
    const bow = (r() < 0.5 ? -1 : 1) * H * (0.10 + r() * 0.22);   // 秆的弧线
    const w = 0.40 + r() * 0.22;
    const tx = bx + lean, ty = -h;

    // 秆：三次曲线，带明显的弧
    add(`M${bx} 0C${bx + bow * 0.55} ${-h * 0.36} ${tx - bow * 0.35} ${-h * 0.74} ${tx} ${ty}`, STEM[i % 2], w);

    // 叶：秆的中上段斜挑出去一两片
    const nl = 1 + Math.floor(r() * 2);
    for (let k = 0; k < nl; k++) {
      const t = 0.30 + r() * 0.40;
      const px = bx + lean * t + bow * Math.sin(t * Math.PI) * 0.5, py = -h * t;
      const dl = (r() < 0.5 ? -1 : 1) * H * (0.18 + r() * 0.14);
      const dy = -H * (0.08 + r() * 0.10);
      add(`M${px} ${py}Q${px + dl * 0.42} ${py + dy * 0.30} ${px + dl} ${py + dy}`, LEAF[k % 2], w * 0.8);
    }

    // 花穗（主体）：穗轴 + 只长在一侧的密集羽枝
    const PL = h * (0.36 + r() * 0.16);
    const bend = (r() - 0.5) * 0.9;
    const tipx = tx + bend * PL * 0.45, tipy = ty - PL;
    add(`M${tx} ${ty}Q${tx + bend * PL * 0.20} ${ty - PL * 0.55} ${tipx} ${tipy}`, SPINE, w * 0.8);

    const side = r() < 0.5 ? -1 : 1;            // 整穗朝一侧
    const NB = 20;
    for (let k = 0; k < NB; k++) {
      const t = 0.04 + 0.94 * (k / (NB - 1));
      const px = tx + (tipx - tx) * t + bend * Math.sin(t * Math.PI) * PL * 0.10;
      const py = ty - PL * t;
      const bl = PL * (0.38 + r() * 0.42);      // 长短不一，与位置无关
      const ex = px + side * bl * (0.80 + r() * 0.30);
      const ey = py - bl * (0.02 + r() * 0.28);
      add(`M${px} ${py}Q${px + side * bl * 0.40} ${py - bl * 0.38} ${ex} ${ey}`,
        BARB[Math.floor(r() * BARB.length)], w * (0.50 + r() * 0.18));
    }
  }

  // 深色的秆/穗轴先画，白色的羽枝最后画
  const order = x => (x === SPINE ? 1 : STEM.includes(x) || LEAF.includes(x) ? 0 : 2);
  const list = [...batches.values()].sort((a, b) => order(a.stroke) - order(b.stroke));
  const out = { batches: list, ground: [0, 0], L: 0, H };
  CACHE.set(key, out);
  return out;
}
