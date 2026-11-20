// 坠入数字海 · 胶囊 → ∞ → 郁金香花园（15s）
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '坠入数字海', ACTS, createState, buildTimeline, createScene });
