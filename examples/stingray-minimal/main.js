// 最小案例 · 点阵鳐绕圈游
// 跑法：pnpm dev 后打开 http://localhost:5173/examples/stingray-minimal/
// 这个案例只用三样东西：core/stage（页面外壳）、core/timeline（节奏）、core/elements/stingray（点阵鳐）
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '最小案例 · 点阵鳐', ACTS, createState, buildTimeline, createScene });
