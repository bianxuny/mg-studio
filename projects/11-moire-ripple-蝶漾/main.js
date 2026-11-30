// 蝶漾
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '蝶漾', ACTS, createState, buildTimeline, createScene });
