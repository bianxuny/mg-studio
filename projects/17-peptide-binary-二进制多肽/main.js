// 二进制多肽
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '二进制多肽', ACTS, createState, buildTimeline, createScene });
