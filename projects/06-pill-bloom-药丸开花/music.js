// 06 配乐（原创合成）· D 大调五声 · 节奏与画面对齐
//  生长：拨弦随生长波从左到右上行、声像从左扫到右
//  盛开：一声铃 + 铺底和弦打开
//  脱落：钟琴下行（左→右）
//  飞舞：Dmaj9 琶音循环、声像绕圈（像花瓣绕着药丸转）+ 风声
import { renderScore, m } from '../../core/audio/synth.js';
import { ACTS } from './timeline.js';

export function music(duration) {
  return renderScore(duration, a => {
    const A = ACTS;
    // 铺底：Gmaj9 → Dmaj9/F#
    a.pad(['G2', 'D3', 'B3', 'F#4', 'A4'].map(m), 0.1, A.盛开 + 1.0, { vol: 0.045, attack: 2.2, release: 1.6, cutoff: [450, 1900] });
    a.pad(['F#2', 'D3', 'A3', 'C#4', 'E4'].map(m), A.盛开, duration, { vol: 0.042, attack: 1.4, release: 1.2, cutoff: [1900, 900] });

    // 生长：14 个拨弦，五声音阶上行，略加速；声像左 → 右
    const up = ['D4', 'E4', 'F#4', 'A4', 'B4', 'D5', 'E5', 'F#5', 'A5', 'B5', 'D6', 'E6', 'F#6', 'A6'].map(m);
    up.forEach((n, i) => { const k = i / (up.length - 1); a.pluck(n, A.生长 + 0.15 + 3.1 * Math.pow(k, 0.85), { vol: 0.1 + 0.04 * k, decay: 1.1, pan: -0.8 + 1.6 * k }); });

    // 盛开：铃
    a.bell(m('D5'), A.盛开 + 0.15, { vol: 0.08, decay: 3.4 });
    a.bell(m('A5'), A.盛开 + 0.2, { vol: 0.05, decay: 3.0, pan: 0.2 });
    a.pluck(m('D3'), A.盛开 + 0.15, { vol: 0.12, decay: 1.8 });

    // 脱落：钟琴下行，左 → 右
    const down = ['B6', 'A6', 'F#6', 'E6', 'D6', 'B5', 'A5', 'F#5', 'E5', 'D5'].map(m);
    down.forEach((n, i) => { const k = i / (down.length - 1); a.glock(n, A.脱落 + 0.05 + 1.2 * k, { vol: 0.055, pan: -0.7 + 1.4 * k }); });

    // 飞舞：Dmaj9 琶音循环，声像绕圈；最后渐弱
    const arp = ['F#4', 'A4', 'C#5', 'E5', 'A5', 'E5', 'C#5', 'A4'].map(m), step = 0.3;
    for (let t = A.飞舞 + 0.3, i = 0; t < duration - 0.4; t += step, i++) {
      const fade = Math.min(1, (duration - t) / 2.5);
      a.pluck(arp[i % arp.length], t, { vol: 0.055 * fade, decay: 0.9, pan: 0.75 * Math.sin(i * 0.55) });
    }
    a.wind(A.脱落, duration, { vol: 0.045, freq: [450, 1300, 650], panHz: 0.2 });
  }, { gain: 2.4 });   // 整体响度（峰值约 0.65，留出余量）
}
