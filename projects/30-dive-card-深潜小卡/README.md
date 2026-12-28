# 30 · 深潜小卡（DEEP-SEA UI）

> 深海主题 **UI 组件**项目：一张半透明玻璃「遥测卡」+ 视窗里的一条点阵鳐鱼。
> 16.0 s 无缝循环：同一时钟驱动视窗里的鱼下潜（0 → 1200 m）和左侧日志逐行打勾。

## 画幅与循环

- 画幅：`poster` 1080×1350（4:5，`main.js` 里 `format: 'poster'`）
- 时长：16.0 s 无缝循环
- 导出：`pnpm export --project 30-dive-card-深潜小卡 --format poster`

## 画面构成（自下而上）

| 层 | 内容 | 文件 / 函数 |
| --- | --- | --- |
| 1 | 深海底色 `#050B15 → #0A1626` 纵向渐变（只有这一层，没有网格 / 海雪 / 颗粒 / 暗角） | `scene.js` render |
| 2 | 遥测卡：玻璃底（圆角 24、投影 blur38）+ 描边渐变；顶栏 `✓ SONAR LINK · LOOP 16.0 s`、路径行 `▸ dive/loop-16s.log`、5 行日志、DEPTH 进度条、右侧实时视窗、LIVE 行、卡底细字 | `drawCard` |
| 3 | 视窗：2× 离屏画布 660×760，深海底色 + 鱼的生物光晕 + 点阵鳐鱼 + 骨骼（α 0.8）；按 330×380 画进圆角视窗 | `feed.js` `createScene` |
| 4 | 卡片垂直居中（y=397, h=556） | `scene.js` `CARD` |

已去掉的干扰元素：灯塔/信标、主副光束、卡面光束点阵、海雪、颗粒、暗角、左上品牌与左下文案、外层等距网格、`28 → 30` 之类的编号引用。

## 视窗里的鱼（`feed.js`）

- 只保留 28 的深度 / 速度曲线和鱼的姿态（`pose` / `depthAt` / `speedAt`），不再画 28 的 HUD / 雷达环 / 网格 / 海雪 / 白色水面过渡。
- 镜头：`createIso(660, 760, { originY: 0.77 })` + `ZOOM 1.35` 绕画布中心放大，鱼基本居中。
- 背景固定为深海底色（`#06101E → #0B1E34`），不随深度变白。
- 点阵与骨骼来自 `ray.js` / `bones.js`（原样拷贝自 28）。

## 日志打勾时刻（由 28 的深度曲线解出）

| 深度 | 时刻 t | PRESSURE | DESCENT |
| --- | --- | --- | --- |
| 0050 m | 2.497 s | 6 atm | 59.2 m/s |
| 0350 m | 5.758 s | 36 atm | 96.3 m/s |
| 0650 m | 8.874 s | 66 atm | 96.3 m/s |
| 0950 m | 11.989 s | 96 atm | 96.3 m/s |
| 1100 m | 13.583 s | 111 atm | 83.5 m/s |

## 方案静态帧与鳐形光标

- `preview.html` + `preview.js`：四个方案的静态确认帧（`node tools/_preview30.mjs` 截到 `exports/30-dive-card-深潜小卡/preview/scheme1..4.png`）。
- `ray-cursor.js`：鳐形光标组件（鼻尖追指针、悬停蜷鳍、点击脉冲 + 回声环 + 磷光余辉、尾迹）；`ray-cursor.html` + `ray-cursor-demo.js` 是可交互演示页（`node tools/_raycursor30.mjs` 截四态帧）。

## 文件

- `scene.js` UI 卡片与整幅画面；`feed.js` 视窗里的鱼；`ray.js / bones.js` 点阵鳐鱼与骨骼模型；`timeline.js` `ACTS = { 循环: 0, 结束: 16.0 }`。
- 临时工具：`tools/_card30.mjs`（按时刻截帧）。
- 风格规范沉淀在 `.claude/skills/deep-sea-ui/SKILL.md`。
