// 肋骨圣诞树
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '肋骨圣诞树', ACTS, createState, buildTimeline, createScene });
