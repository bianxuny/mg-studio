// 15 配乐（原创合成）· D 小调 · 冷、紧、有推进感
//  起飞：心跳般的低音脉冲，随蝴蝶加速越跳越密
//  分叉→冲出：上行拨弦跟着蝴蝶往上走
//  3.2s 出画：一记重音 + 铃
//  网成形：循环琶音，声像跟着锁链网缓慢左右摆
//  全程垫一层风声
import { renderScore, m } from '../../core/audio/synth.js';
import { ACTS } from './timeline.js';

export function music(duration) {
  return renderScore(duration, a => {
    const A = ACTS;

    // ── 铺底：低音持续（D 小调），中段转到 Bb，尾段回到 D ──
    a.pad(['D2', 'A2', 'D3', 'F3'].map(m), 0.0, A.交织 + 0.6, { vol: 0.05, attack: 2.4, release: 1.4, cutoff: [280, 1100] });
    a.pad(['Bb1', 'F2', 'Bb2', 'D3'].map(m), A.交织, 7.2, { vol: 0.05, attack: 1.6, release: 1.6, cutoff: [900, 1400] });
    a.pad(['D2', 'A2', 'E3', 'F3'].map(m), 7.2, duration, { vol: 0.045, attack: 1.8, release: 2.0, cutoff: [1200, 600] });

    // ── 低音脉冲：像心跳，蝴蝶越快跳得越密 ──
    const pulse = (t0, t1, gap0, gap1, vol0, vol1) => {
      let t = t0, i = 0;
      while (t < t1 - 0.02) {
        const k = Math.min(1, (t - t0) / Math.max(1e-3, t1 - t0));
        a.pluck(m(i % 4 === 3 ? 'A2' : 'D2'), t, { vol: vol0 + (vol1 - vol0) * k, decay: 0.42 });
        t += gap0 + (gap1 - gap0) * k; i++;
      }
    };
    pulse(0.3, A.冲出, 0.62, 0.20, 0.10, 0.17);
    pulse(A.交织 + 0.2, duration - 1.6, 0.5, 0.5, 0.09, 0.09);

    // ── 起飞 → 冲出：上行拨弦，跟着蝴蝶往上走 ──
    const up = ['D4', 'F4', 'A4', 'Bb4', 'D5', 'F5', 'A5', 'Bb5', 'D6', 'F6', 'A6'].map(m);
    up.forEach((n, i) => {
      const k = i / (up.length - 1);
      a.pluck(n, 1.5 + 1.7 * Math.pow(k, 1.25), { vol: 0.07 + 0.05 * k, decay: 0.85, pan: -0.25 + 0.5 * k });
    });

    // ── 蝴蝶出画：一记重音 + 铃 ──
    a.bell(m('D4'), 3.2, { vol: 0.10, decay: 3.6 });
    a.pluck(m('D2'), 3.2, { vol: 0.16, decay: 2.2 });
    a.glock(m('A6'), 3.2, { vol: 0.06, decay: 1.6, pan: 0.3 });

    // ── 网成形：循环琶音，声像跟着网的旋转缓慢左右摆 ──
    const arp = ['D4', 'A4', 'F5', 'A4', 'Bb4', 'F5', 'D5', 'A4'].map(m);
    let t = A.交织 + 0.1, i = 0;
    while (t < duration - 0.6) {
      const fade = Math.min(1, (duration - t) / 2.2);
      a.pluck(arp[i % arp.length], t, { vol: 0.055 * fade, decay: 0.7, pan: 0.6 * Math.sin(i * 0.42) });
      t += 0.26; i++;
    }

    // ── 风声：全程，网成形后更明显 ──
    a.wind(0.4, A.交织, { vol: 0.03, freq: [400, 1500, 900], panHz: 0.14 });
    a.wind(A.交织, duration, { vol: 0.04, freq: [600, 1100, 500], panHz: 0.09, seed: 11 });
  }, { gain: 1.75 });   // 峰值控制在 0.7 左右
}
