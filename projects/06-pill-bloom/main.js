// 药丸开花
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '药丸开花', ACTS, createState, buildTimeline, createScene });
