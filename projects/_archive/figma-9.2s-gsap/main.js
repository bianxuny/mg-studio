import gsap from 'gsap';
import bubblesAll from './bubbles-all.json';
import { pillAnim, allMolTargets } from './figma-data.js';

// ─── Constants ───
const W = 165, H = 190;
const NS = 'http://www.w3.org/2000/svg';
const svg = document.getElementById('scene');
const DURATION = 9.2;

function el(tag, attrs = {}) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}
function rgb(r, g, b) { return `rgb(${r},${g},${b})`; }
function easeMap(t) {
  if (t === 'EASE_OUT' || t === 'O') return 'power2.out';
  if (t === 'EASE_IN' || t === 'N') return 'power2.in';
  if (t === 'EASE_IN_AND_OUT' || t === 'I') return 'power2.inOut';
  if (t === 'HOLD' || t === 'H') return 'none';
  if (t === 'CUSTOM_CUBIC_BEZIER' || t === 'C') return 'power3.inOut';
  return 'none';
}

// ─── Defs ───
const defs = el('defs');
svg.appendChild(defs);

// Bubble gradient: green vertical with alpha fade (two variants: 38% and 55% start)
function addBubbleGrad(id, alphaStart) {
  const g = el('linearGradient', { id, x1: '0', y1: '0', x2: '0', y2: '1' });
  g.appendChild(el('stop', { offset: '0', 'stop-color': 'rgb(0,228,124)', 'stop-opacity': alphaStart }));
  g.appendChild(el('stop', { offset: '0.5', 'stop-color': 'rgb(0,228,124)', 'stop-opacity': 0.85 }));
  g.appendChild(el('stop', { offset: '1', 'stop-color': 'rgb(0,228,124)', 'stop-opacity': 1 }));
  defs.appendChild(g);
}
addBubbleGrad('bubGrad38', 0.38);
addBubbleGrad('bubGrad55', 0.55);

// Glass gradients
function addLinGrad(id, stops, vertical) {
  const g = el('linearGradient', { id, x1: '0', y1: '0', x2: vertical ? '0' : '1', y2: vertical ? '1' : '0' });
  stops.forEach(([p, r, gg, b, a]) => g.appendChild(el('stop', { offset: p, 'stop-color': `rgb(${r},${gg},${b})`, 'stop-opacity': a })));
  defs.appendChild(g);
}
function addRadGrad(id, stops, cx, cy, r) {
  const g = el('radialGradient', { id, cx: cx || '50%', cy: cy || '50%', r: r || '50%' });
  stops.forEach(([p, r2, gg, b, a]) => g.appendChild(el('stop', { offset: p, 'stop-color': `rgb(${r2},${gg},${b})`, 'stop-opacity': a })));
  defs.appendChild(g);
}

addLinGrad('glassV', [[0,255,255,255,0.99],[0.28,244,249,255,0.97],[0.55,222,235,253,0.96],[0.8,190,212,246,0.95],[1,150,182,235,0.95]], true);
addLinGrad('sheenH', [[0,255,255,255,0.4],[0.45,255,255,255,0],[1,130,168,232,0.22]], false);
addLinGrad('blueTint', [[0,69,137,255,0.28],[0.7,69,137,255,0.12],[1,69,137,255,0.04]], false);
addLinGrad('hiL', [[0,255,255,255,0],[0.4,255,255,255,0.95],[1,255,255,255,0.1]], false);
addLinGrad('hiR', [[0,255,255,255,0.1],[0.6,255,255,255,0.95],[1,255,255,255,0]], false);
addLinGrad('shadeL', [[0,90,135,215,0],[0.5,90,135,215,0.4],[1,90,135,215,0.05]], false);
addLinGrad('shadeR', [[0,90,135,215,0.05],[0.5,90,135,215,0.4],[1,90,135,215,0]], false);
addLinGrad('caustic', [[0,170,215,255,0],[0.5,170,215,255,0.4],[1,170,215,255,0]], false);
addRadGrad('seamL', [[0,235,243,255,0.9],[1,180,205,245,0.95]], '30%', '50%', '70%');
addRadGrad('seamR', [[0,240,247,255,0.9],[1,185,210,246,0.95]], '30%', '50%', '70%');
addRadGrad('volL', [[0,255,255,255,0.5],[0.5,225,238,253,0.2],[1,140,175,235,0.4]], '20%', '40%', '80%');
addRadGrad('volR', [[0,255,255,255,0.55],[0.5,225,238,253,0.25],[1,140,175,235,0.45]], '70%', '40%', '80%');
addRadGrad('specR', [[0,255,255,255,0.9],[1,255,255,255,0]], '50%', '30%', '60%');
addRadGrad('rimLight', [[0,255,255,255,0.55],[0.55,255,255,255,0],[1,255,255,255,0]], '25%', '20%', '65%');

// ─── Capsule builder ───
function buildCapsule(parent, ox, oy, rot) {
  const g = el('g', { transform: `translate(${ox},${oy}) rotate(${rot},20,10)` });
  parent.appendChild(g);
  const left = el('g'); g.appendChild(left);
  const right = el('g'); g.appendChild(right);
  // Left
  left.appendChild(el('rect', { x:1.67,y:3.6,width:18.33,height:12.6,rx:6.3, fill:'url(#glassV)', stroke:rgb(15,98,254),'stroke-width':0.45,'stroke-opacity':0.85 }));
  left.appendChild(el('rect', { x:1.67,y:3.6,width:18.33,height:12.6,rx:6.3, fill:'url(#sheenH)' }));
  left.appendChild(el('rect', { x:1.67,y:3.6,width:18.33,height:12.6,rx:6.3, fill:'url(#rimLight)' }));
  left.appendChild(el('rect', { x:1.67,y:3.6,width:18.33,height:12.6,rx:6.3, fill:'url(#blueTint)' }));
  left.appendChild(el('rect', { x:4.17,y:4.86,width:11.67,height:1.98,rx:0.99, fill:'url(#hiL)' }));
  left.appendChild(el('rect', { x:3.33,y:13.14,width:13.33,height:2.7,rx:1.35, fill:'url(#shadeL)' }));
  left.appendChild(el('rect', { x:4.17,y:14.58,width:11.67,height:1.44,rx:0.72, fill:'url(#caustic)' }));
  left.appendChild(el('path', { d:'M 4.17 7.65 C 6.67 5.22 11.67 4.5 16.67 5.4', fill:'none', stroke:'rgba(255,255,255,0.6)','stroke-width':0.6,'stroke-linecap':'round' }));
  left.appendChild(el('ellipse', { cx:20,cy:9.9,rx:2.08,ry:6.3, fill:'url(#seamL)', stroke:rgb(15,98,254),'stroke-width':0.35,'stroke-opacity':0.5, opacity:0.55 }));
  left.appendChild(el('rect', { x:1.67,y:3.6,width:8.33,height:12.6,rx:6.3, fill:'url(#volL)' }));
  // Right
  right.appendChild(el('rect', { x:20,y:3.6,width:18.33,height:12.6,rx:6.3, fill:'url(#glassV)', stroke:rgb(15,98,254),'stroke-width':0.45,'stroke-opacity':0.85 }));
  right.appendChild(el('rect', { x:20,y:3.6,width:18.33,height:12.6,rx:6.3, fill:'url(#sheenH)' }));
  right.appendChild(el('rect', { x:20,y:3.6,width:18.33,height:12.6,rx:6.3, fill:'url(#rimLight)' }));
  right.appendChild(el('rect', { x:23.33,y:4.86,width:11.67,height:1.98,rx:0.99, fill:'url(#hiR)' }));
  right.appendChild(el('rect', { x:22.5,y:13.14,width:13.33,height:2.7,rx:1.35, fill:'url(#shadeR)' }));
  right.appendChild(el('rect', { x:23.33,y:14.58,width:11.67,height:1.44,rx:0.72, fill:'url(#caustic)' }));
  right.appendChild(el('path', { d:'M 22.5 5.4 C 27.5 4.5 32.5 5.22 35.83 7.65', fill:'none', stroke:'rgba(255,255,255,0.6)','stroke-width':0.6,'stroke-linecap':'round' }));
  right.appendChild(el('ellipse', { cx:18.75,cy:9.9,rx:2.08,ry:6.3, fill:'url(#seamR)', stroke:rgb(15,98,254),'stroke-width':0.35,'stroke-opacity':0.5, opacity:0.45 }));
  right.appendChild(el('rect', { x:30,y:3.6,width:8.33,height:12.6,rx:6.3, fill:'url(#volR)' }));
  right.appendChild(el('ellipse', { cx:36.42,cy:6.93,rx:0.75,ry:1.35, fill:'url(#specR)' }));
  return { group: g, left, right };
}

// Falling pill
const fallingPill = buildCapsule(svg, 64.1, 60.4, -8);
// Reveal layer
const revealGroup = el('g', { id: 'reveal', opacity: 0 });
svg.appendChild(revealGroup);
buildCapsule(revealGroup, 64, 132, -8);

// ─── Bubbles (540 exact from Figma) ───
const bubbleGroup = el('g', { id: 'bubbles' });
svg.appendChild(bubbleGroup);
const bubbleEls = [];
for (const b of bubblesAll) {
  const [x, y, ch, alpha, st, po, do_, et, etx, ety] = b;
  const gradId = alpha <= 40 ? 'bubGrad38' : 'bubGrad55';
  const t = el('text', { x, y, fill: `url(#${gradId})`, 'font-size': 3, opacity: 0, class: 'digit' });
  t.textContent = ch ? '1' : '0';
  bubbleGroup.appendChild(t);
  bubbleEls.push({ el: t, st, po, do_, et, etx, ety });
}

// ─── Molecule reveal digits (2015) ───
const molGroup = el('g', { id: 'mol-digits' });
revealGroup.appendChild(molGroup);
const molEls = [];
const TOTAL_MOL = 2015;
const sampled = allMolTargets;
for (let i = 0; i < TOTAL_MOL; i++) {
  const si = Math.floor(i / TOTAL_MOL * sampled.length);
  const s = sampled[Math.min(si, sampled.length - 1)];
  const [fx, fy, ch, sc, op] = s;
  const jx = ((i * 7) % 11 - 5) * 0.35;
  const jy = ((i * 13) % 9 - 4) * 0.3;
  const tx = fx + jx, ty = fy + jy;
  const hx = 74 + (i % 20) * 0.8;
  const hy = 138 + Math.floor(i / 20) * 0.12;
  const t = el('text', { x: hx, y: hy, fill: 'rgb(0,160,87)', 'font-size': 1, opacity: 0.08, class: 'digit' });
  t.textContent = ch ? '1' : '0';
  molGroup.appendChild(t);
  molEls.push({ el: t, hx, hy, tx, ty, sc, op, idx: i });
}

// ─── GSAP Timeline ───
const tl = gsap.timeline({ paused: true });

// Pill fall animation (exact keyframes)
gsap.set(fallingPill.group, { opacity: 0, x: 0, y: -48, rotation: 8, transformOrigin: '20px 10px' });
function applyKF(target, kfs, prop) {
  for (let i = 0; i < kfs.length - 1; i++) {
    const [t0, v0, e0] = kfs[i];
    const [t1, v1] = kfs[i + 1];
    const dur = t1 - t0;
    if (dur <= 0) continue;
    const vars = { duration: dur, ease: easeMap(e0) };
    vars[prop] = v1;
    tl.to(target, vars, t0);
  }
}
applyKF(fallingPill.group, pillAnim.opacity, 'opacity');
applyKF(fallingPill.group, pillAnim.tx, 'x');
applyKF(fallingPill.group, pillAnim.ty, 'y');
applyKF(fallingPill.group, pillAnim.rotation, 'rotation');

// Bubbles: exact timing from Figma data
// Pattern: hidden until st → quick fade to po (0.06s EASE_OUT) → linear decay to do_ → fade to 0 at et (EASE_IN_AND_OUT)
// Translation: multi-step LINEAR from 0 to (etx, ety) over duration (et - st)
for (const b of bubbleEls) {
  const { el: t, st, po, do_, et, etx, ety } = b;
  if (st >= 6) continue;
  const fadeInDur = 0.06;
  const decayStart = st + fadeInDur;
  // Find decay time: approximately st + (et-st)*0.4 based on Figma pattern
  const decayTime = st + (et - st) * 0.4;
  const fadeOutStart = et - 0.3;
  
  tl.to(t, { opacity: po, duration: fadeInDur, ease: 'power2.out' }, st);
  tl.to(t, { opacity: do_, duration: Math.max(0.01, fadeOutStart - decayStart), ease: 'none' }, decayStart);
  tl.to(t, { opacity: 0, duration: 0.3, ease: 'power2.inOut' }, fadeOutStart);
  
  // Translation: approximate multi-step linear as single power1.out (visually very close at 3px)
  tl.to(t, { x: etx, y: ety, duration: et - st, ease: 'power1.out' }, st);
}

// Reveal layer
tl.to(revealGroup, { opacity: 1, duration: 0.2, ease: 'none' }, 6.0);

// Molecule burst → attract → settle
for (const m of molEls) {
  const { el: t, hx, hy, tx, ty, sc, op, idx } = m;
  const stagger = (idx % 30) * 0.012;
  const bStart = 6.5 + stagger;
  const bPeak = 7.5 + stagger * 0.4;
  const aEnd = 8.1 + stagger * 0.3;
  const sEnd = 8.58;
  const ang = (idx * 2.399963) % (Math.PI * 2);
  const dist = 35 + (idx % 60) * 1.1;
  const bx = Math.cos(ang) * dist;
  const by = Math.sin(ang) * dist;
  tl.to(t, { x: bx, y: by, duration: bPeak - bStart, ease: 'power2.out' }, bStart);
  tl.to(t, { x: tx - hx, y: ty - hy, duration: aEnd - bPeak, ease: 'power3.in' }, bPeak);
  tl.to(t, { opacity: op * 0.85, duration: aEnd - bPeak, ease: 'power2.inOut' }, bPeak);
  tl.to(t, { scale: sc, opacity: op, duration: sEnd - aEnd, ease: 'power2.out' }, aEnd);
  tl.to(t, { opacity: Math.min(1, op * 1.12), duration: 0.1, ease: 'power2.out' }, 8.2);
  tl.to(t, { opacity: op, duration: 0.16, ease: 'power2.inOut' }, 8.3);
}

// Breathe hold
tl.to(molGroup, { scale: 1.003, transformOrigin: '82px 145px', duration: 0.3, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 8.7);

// ─── Controls ───
const btnPlay = document.getElementById('btn-play');
const btnRestart = document.getElementById('btn-restart');
const progressBar = document.getElementById('timeline-progress');
const timelineBar = document.getElementById('timeline-bar');
btnPlay.addEventListener('click', () => {
  if (tl.isActive()) { tl.pause(); btnPlay.textContent = '继续'; }
  else { tl.play(); btnPlay.textContent = '暂停'; }
});
btnRestart.addEventListener('click', () => { tl.restart(); btnPlay.textContent = '暂停'; });
gsap.ticker.add(() => { progressBar.style.width = `${tl.progress() * 100}%`; });
timelineBar.addEventListener('click', e => {
  const r = timelineBar.getBoundingClientRect();
  tl.progress((e.clientX - r.left) / r.width).pause();
  btnPlay.textContent = '继续';
});
tl.play();
