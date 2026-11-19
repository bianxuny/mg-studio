// GSAP 时间轴脚手架：幕（ACTS）= label，状态（S）= 唯一数据源，场景只读 S
import gsap from 'gsap';

// 只取一次值的采样器：可在任意时刻 t 求某个属性的值（算速度、拖尾、历史位置时用）
function sampler(list) {
  return t => {
    let v = list[0].from;
    for (const { tw, from, to, ease } of list) {
      const st = tw.startTime(), d = tw.duration();
      if (t < st) break;
      v = from + (to - from) * ease(d ? Math.min(1, (t - st) / d) : 1);
    }
    return v;
  };
}

/**
 * const { tl, T, hit, finish } = createTimeline(S, ACTS);
 *   T(from, to, position)        —— fromTo 补间；position 可写 '打开+=0.4' 这样的幕标签
 *   hit(prop, peak, decay, ease, at) —— 冲击脉冲：瞬间到 peak，再按 ease 衰减回 0
 *   finish() → { tl, F }          —— F[prop](t) 为采样器
 * 片长 = ACTS 里的最大值（约定写成「结束」）
 */
export function createTimeline(S, ACTS) {
  const tl = gsap.timeline({ paused: true, repeat: -1 });
  for (const [name, at] of Object.entries(ACTS)) tl.addLabel(name, at);
  const rec = {};
  const T = (from, to, position) => {
    const tw = gsap.fromTo(S, from, { ...to, immediateRender: false });
    tl.add(tw, position);
    const ease = gsap.parseEase(to.ease || 'none');
    for (const k of Object.keys(from)) if (k in to) (rec[k] ||= []).push({ tw, from: from[k], to: to[k], ease });
    return tw;
  };
  const hit = (prop, peak, decay, ease, at) => {
    T({ [prop]: 0 }, { [prop]: peak, duration: 0.03, ease: 'none' }, at);
    T({ [prop]: peak }, { [prop]: 0, duration: decay, ease }, typeof at === 'number' ? at + 0.03 : `${at}+=0.03`);
  };
  const finish = () => {
    // ⚠️ 不能用 tl.duration(x) 定片长 —— 那会改 timeScale，整片被压缩/拉伸。用一个空 set 占位到片尾。
    tl.set({}, {}, Math.max(...Object.values(ACTS)));
    const F = {};
    for (const [k, list] of Object.entries(rec)) F[k] = sampler(list);
    return { tl, F };
  };
  return { tl, T, hit, finish };
}
