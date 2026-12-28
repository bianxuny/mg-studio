// 与鲨共舞
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '与鲨共舞', ACTS, createState, buildTimeline, createScene });
