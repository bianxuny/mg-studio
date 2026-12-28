// 芦苇元素（金秋版）：一丛 = 2–3 根细秆，秆顶一穗只朝一侧的羽状花穗（主体），秆上 1–2 片叶。
// 配色取实物秋态：秆与叶是深金褐，花穗接近白色（只在穗轴保留一点金）。
// 羽枝密集（每穗 40 根），长短不一，没有「越靠穗尖越短」的规则。
// 秆子只用一条二次曲线；**所有秆子朝同一侧弯**（顺风），花穗也偏向同一侧。
// 为了性能，同一丛里同色同粗细的笔画合并成一个 Path2D，一丛只要几次 stroke。
// 用法与 core/elements/tulip.js 一致：局部坐标向上为 -y，ground 是根部落点。

// IBM Carbon yellow：40/50 做秆叶（秋黄），60 做穗轴；羽枝走中性/暖白
const STEM = ['#D2A106', '#B28600'];
const LEAF = ['#D2A106', '#B28600'];
const SPINE = '#8E6A00';                       // yellow 60
// 羽枝：主体是白。用「很浅的暖灰」当羽毛的厚度，纯白只做高光，
// 只留一点 yellow 20 当秋色，不然整片会变成奶黄。
const BARB = ['#FCF4D6', '#FCF4D6', '#FCF4D6', '#EFE6CC', '#EFE6CC', '#F2EEE2', '#F8E6A0'];

// 回春：同一套几何，换一套春绿 —— 秆叶走 Carbon green 40/50/60，穗轴压深一档。
// 因为只是换色，绿色丛和金色丛共用一份几何，各画一遍、按进度交叉淡入就是「变绿」。
const STEM_G = ['#24A148', '#198038'];
const LEAF_G = ['#42BE65', '#24A148'];
const SPINE_G = '#0E6027';
const BARB_G = ['#A7F0BA', '#A7F0BA', '#74E792'];

const DIR = 1;                                  // 全部朝同一侧弯（+X = 屏幕右，顺风方向）

function lcg(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

const CACHE = new Map();

export function reedClump(v, toneSel = 0, spring = false) {
  const key = `${v}|${toneSel}|${spring ? 'g' : 'a'}`;
  if (CACHE.has(key)) return CACHE.get(key);

  const STEM = spring ? STEM_G : ['#D2A106', '#B28600'];
  const LEAF = spring ? LEAF_G : ['#D2A106', '#B28600'];
  const SP = spring ? SPINE_G : SPINE;
  const BB = spring ? BARB_G : BARB;

  const r = lcg(4099 + v * 7919);
  const n = 2 + Math.floor(r() * 2);            // 2–3 根秆
  const H = 26 + r() * 10;                      // 丛高（局部单位）

  const batches = new Map();
  const add = (d, stroke, width, kind) => {
    const w = Math.round(width * 20) / 20;
    const k2 = `${kind}|${stroke}|${w}`;
    let b = batches.get(k2);
    if (!b) { b = { stroke, width: w, kind, path: new Path2D() }; batches.set(k2, b); }
    b.path.addPath(new Path2D(d));
  };

  for (let i = 0; i < n; i++) {
    const fi = n === 1 ? 0 : i / (n - 1) - 0.5;
    const h = H * (0.72 + r() * 0.33);
    const bx = fi * H * 0.20 + (r() - 0.5) * H * 0.08;
    const w = 0.40 + r() * 0.22;

    // 秆：基部几乎竖直，到上半段才逐渐倾出去 —— 控制点贴近根部中线，
    // 于是横向单调增大，是一条「越往上越弯」的弧，不会在中段鼓出去再兜回来
    const tx = bx + DIR * H * (0.22 + r() * 0.16);
    const cx = bx + DIR * H * (0.05 + r() * 0.05);
    const ty = -h;
    add(`M${bx} 0Q${cx} ${-h * 0.55} ${tx} ${ty}`, STEM[i % 2], w, 'body');

    // 叶：秆的中上段斜挑出去一两片
    const nl = 1 + Math.floor(r() * 2);
    for (let k = 0; k < nl; k++) {
      const t = 0.30 + r() * 0.40;
      const q = (1 - t) * (1 - t) * bx + 2 * (1 - t) * t * cx + t * t * tx;
      const px = q, py = -h * t;
      const dl = (r() < 0.5 ? -1 : 1) * H * (0.18 + r() * 0.14);
      const dy = -H * (0.08 + r() * 0.10);
      add(`M${px} ${py}Q${px + dl * 0.42} ${py + dy * 0.30} ${px + dl} ${py + dy}`, LEAF[k % 2], w * 0.8, 'body');
    }

    // 花穗（主体）：顺着秆梢的切线长出去、再往下垂 —— 秆和穗是同一条弧的两段
    const tang = (tx - cx) / (h * 0.45);            // 秆梢的横向斜率（每下降 1 个单位走多远）
    const PL = h * (0.36 + r() * 0.16);
    const sco = 0.75 + r() * 0.60;                  // 穗比秆再垂一点
    const tipx = tx + tang * PL * sco, tipy = ty - PL;
    const mcx = tx + tang * PL * 0.5 * sco;
    const qx = t => (1 - t) * (1 - t) * tx + 2 * (1 - t) * t * mcx + t * t * tipx;
    const qy = t => (1 - t) * (1 - t) * ty + 2 * (1 - t) * t * (ty - PL * 0.5) + t * t * tipy;
    add(`M${tx} ${ty}Q${mcx} ${ty - PL * 0.5} ${tipx} ${tipy}`, SP, w * 0.8, 'spine');

    const side = -DIR;   // 羽枝朝秆的背面一侧
    // Some plumes come out almost pure white, the rest stay cream — random, so the
    // field gains another layer of tone on top of the depth fade.
    const wht = r();
    const NB = 40;
    for (let k = 0; k < NB; k++) {
      const t = 0.03 + 0.95 * (k / (NB - 1));
      const px = qx(t), py = qy(t);
      const bl = PL * (0.38 + r() * 0.42);      // 长短不一，与位置无关
      const ex = px + side * bl * (0.80 + r() * 0.30);
      const ey = py - bl * (0.02 + r() * 0.28);
      const tone = r() < (wht > 0.58 ? 0.78 : 0.10) ? '#FFFFFF' : BB[Math.floor(r() * BB.length)];
      add(`M${px} ${py}Q${px + side * bl * 0.40} ${py - bl * 0.38} ${ex} ${ey}`,
        tone, w * (0.42 + r() * 0.16), tone === '#FFFFFF' ? 'white' : 'barb');
    }
  }

  // 秆叶最先，穗轴第二，普通羽枝第三，纯白羽枝最后（它要压在暖色之上）
  const KIND = { body: 0, spine: 1, barb: 2, white: 3 };
  const list = [...batches.values()].sort((a, b) => KIND[a.kind] - KIND[b.kind]);
  const out = { batches: list, ground: [0, 0], L: 0, H };
  CACHE.set(key, out);
  return out;
}

// 新芽：回春时从根部窜出来的几片嫩叶，局部坐标和丛一致（根在 0,0，向上为 -y）。
// 只是一条细弧，没别的装饰 —— 它一出现，光秃的秆子下面就有了新东西。
export function sprout(v, H) {
  const key = `new|${v}`;
  if (CACHE.has(key)) return CACHE.get(key);
  const r = lcg(3167 + v * 5501);
  const p = new Path2D();
  const n = 2 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const h = H * (0.42 + r() * 0.38);
    const dir = (i % 2 ? 1 : -1) * (0.30 + r() * 0.85);
    const bx = (r() - 0.5) * H * 0.12;
    p.moveTo(bx, 0);
    p.quadraticCurveTo(bx + dir * h * 0.14, -h * 0.68, bx + dir * h * 0.42, -h);
  }
  CACHE.set(key, p);
  return p;
}
