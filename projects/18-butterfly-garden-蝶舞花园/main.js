// 蝶舞花园
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '蝶舞花园', ACTS, createState, buildTimeline, createScene });
