// 骨骼开花 · 分支（从 19 号拉出来的独立版本，肋骨动画与 19 号一致）
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '骨骼开花·分支', ACTS, createState, buildTimeline, createScene });
