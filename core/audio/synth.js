// 离线合成配乐（WebAudio OfflineAudioContext）：确定性、可复现、无版权问题
// 用法：const buf = await renderScore(duration, api => { api.pad([...], 0, 5); api.pluck(...); ... });
// 所有音色都是代码合成：pad（柔和铺底）、pluck（拨弦）、bell（铃）、glock（钟琴）、wind（风声噪音）
import { rng } from '../math.js';

export const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// 'F#4' → midi
export const m = name => { const r = name.match(/^([A-G])(#|b)?(-?\d)$/); return 12 * (+r[3] + 1) + NOTE[r[1]] + (r[2] === '#' ? 1 : r[2] === 'b' ? -1 : 0); };

function impulse(ctx, seconds, seed) {
  const r = rng(seed), len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  return buf;
}
function noise(ctx, seconds, seed) {
  const r = rng(seed), len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
  return buf;
}

export async function renderScore(duration, build, { sampleRate = 48000, reverb = 0.38, fadeOut = 1.6, gain = 0.9, seed = 7 } = {}) {
  const ctx = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
  const master = ctx.createGain(); master.gain.setValueAtTime(gain, 0);
  master.gain.setValueAtTime(gain, Math.max(0, duration - fadeOut)); master.gain.linearRampToValueAtTime(0.0001, duration);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.3;
  const bus = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain(), conv = ctx.createConvolver();
  conv.buffer = impulse(ctx, 3.2, seed); wet.gain.value = reverb; dry.gain.value = 1;
  bus.connect(dry).connect(comp); bus.connect(conv).connect(wet).connect(comp); comp.connect(master).connect(ctx.destination);

  const out = (node, pan = 0) => { const p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p).connect(bus); return p; };
  const env = (g, t0, a, peak, t1, rel) => { g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(peak, t0 + a); g.gain.setValueAtTime(peak, Math.max(t0 + a, t1)); g.gain.linearRampToValueAtTime(0.0001, Math.max(t0 + a, t1) + rel); };

  const api = {
    ctx,
    // 柔和铺底：每个音两只轻微失谐的振荡器 → 低通（cutoff 可随时间打开）
    pad(midis, t0, t1, { vol = 0.05, attack = 1.6, release = 1.4, cutoff = [700, 1800], pan = 0 } = {}) {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.4;
      f.frequency.setValueAtTime(cutoff[0], t0); f.frequency.linearRampToValueAtTime(cutoff[1], t1);
      const g = ctx.createGain(); env(g, t0, attack, 1, t1, release); f.connect(g); out(g, pan);
      midis.forEach((mm, i) => { for (const [type, det] of [['triangle', -6], ['sawtooth', 7]]) {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz(mm); o.detune.value = det + (i % 2 ? 3 : -3);
        const og = ctx.createGain(); og.gain.value = vol * (type === 'sawtooth' ? 0.35 : 1); o.connect(og).connect(f); o.start(t0); o.stop(t1 + release + 0.1);
      } });
    },
    // 拨弦：三角波 + 高八度正弦，快速衰减
    pluck(mm, t, { vol = 0.12, decay = 0.9, pan = 0 } = {}) {
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(900, t + decay);
      f.connect(g); out(g, pan);
      for (const [type, mult, v] of [['triangle', 1, 1], ['sine', 2, 0.35]]) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz(mm) * mult; const og = ctx.createGain(); og.gain.value = v; o.connect(og).connect(f); o.start(t); o.stop(t + decay + 0.05); }
    },
    // 铃：非谐泛音，长衰减
    bell(mm, t, { vol = 0.09, decay = 3.2, pan = 0 } = {}) {
      [[1, 1, 1], [2.76, 0.45, 0.6], [5.4, 0.22, 0.4], [8.93, 0.1, 0.25]].forEach(([mult, v, d]) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(mm) * mult;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + decay * d);
        o.connect(g); out(g, pan); o.start(t); o.stop(t + decay * d + 0.05);
      });
    },
    // 钟琴：清脆短促
    glock(mm, t, { vol = 0.07, decay = 1.1, pan = 0 } = {}) {
      [[1, 1], [3, 0.3], [6.2, 0.08]].forEach(([mult, v]) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(mm) * mult;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + decay / mult ** 0.3);
        o.connect(g); out(g, pan); o.start(t); o.stop(t + decay + 0.05);
      });
    },
    // 风声：带通噪音，频率与声像随时间移动（声像可绕圈）
    wind(t0, t1, { vol = 0.05, freq = [500, 1400, 700], q = 1.2, panHz = 0.18, seed: s = 3 } = {}) {
      const src = ctx.createBufferSource(); src.buffer = noise(ctx, t1 - t0 + 0.5, s);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
      f.frequency.setValueAtTime(freq[0], t0); f.frequency.linearRampToValueAtTime(freq[1], (t0 + t1) / 2); f.frequency.linearRampToValueAtTime(freq[2], t1);
      const g = ctx.createGain(); env(g, t0, (t1 - t0) * 0.35, vol, t1 - (t1 - t0) * 0.3, (t1 - t0) * 0.3);
      const p = ctx.createStereoPanner(); const lfo = ctx.createOscillator(); lfo.frequency.value = panHz; const lg = ctx.createGain(); lg.gain.value = 0.7;
      lfo.connect(lg).connect(p.pan); lfo.start(t0); lfo.stop(t1 + 0.1);
      src.connect(f).connect(g).connect(p).connect(bus); src.start(t0); src.stop(t1 + 0.2);
    },
  };
  build(api);
  return ctx.startRendering();
}
