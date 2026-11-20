// 药物发现到成药
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '药物发现到成药', ACTS, createState, buildTimeline, createScene });
