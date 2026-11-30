// 蝴蝶飞升
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '蝴蝶飞升', ACTS, createState, buildTimeline, createScene });
