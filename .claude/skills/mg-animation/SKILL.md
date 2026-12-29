---
name: mg-animation
description: 在本仓库（MG Studio）里做新的 MG 动画或修改已有动画时使用 —— 从 Figma/参考视频取素材，用 GSAP + Canvas 搭网页原型，按关键帧联系表与用户迭代，定稿后逐帧导出 MP4。触发词：MG 动画、动效、新动画项目、分镜、节奏、导出视频、Figma 动画、Lottie、关键帧。
---

# MG 动画工作流（MG Studio）

先读：`README.md`（命令与目录）、`docs/design-system.md`（视觉 + 动态规范 + 用户偏好）。
参考实现：`projects/01-digital-sea-坠入数字海/`（已定稿，结构与手法都可照抄）。

## 0. 新项目开工
1. `pnpm new <英文短名> --title "<中文标题>"`，复制 `projects/_template`，自动加编号前缀（如 `03-xxx`）
2. 与用户对齐**简报**，写进 `projects/<名>/README.md`：一句话故事、时长（默认 10–15s）、画幅（默认 card）、参考、素材、风格例外
3. 素材放 `source/`（只读原件），提取出的数据放 `assets/`
4. 参考视频放 `references/`，先 `pnpm sheet references/x.mp4 --every 0.25` 出联系表，**读图后**用表格总结它的分镜与节奏手法（时间 / 画面 / 手法）再给用户
   - 小红书链接：curl 页面 HTML，从中取 `sns-video-*.xhscdn.com/...mp4`，带 `Referer: https://www.xiaohongshu.com/` 下载

## 1. 方案先行（用户明确偏好）
- 大改动、新段落：**先给文字方案**（分镜表：幕 / 时间 / 画面 / 和上一幕怎么接），用户确认后再写代码
- 新造型（花、角色、物件）：**先出静态确认页**（三种状态放大 + 实际尺寸 1:1 场景），确认后再做动画。参考 `projects/01-digital-sea-坠入数字海/tulip-preview.html`
- 用户只要文字方案时，不要动代码和视频

## 2. 写代码的分工
- `timeline.js` = 导演：`ACTS`（幕名 → 秒，最后一个是「结束」= 片长）、`createState()`、`buildTimeline()` 用 `createTimeline(S, ACTS)` 的 `T()` / `hit()` / `finish()`
- `scene.js` = 画面：`createScene(canvas, S, F)` 返回 `{ render(t) }`；大量粒子/花的逐个错落在这里按 ACTS 时刻算（GSAP 管段落，代码管个体）
- 通用能力从 `core/` 取：`createIso`/`drawIsoGrid`、`rng`/缓动、`drawGlyph`、`PALETTE`
- 改 `core/` 前后：用 `projects/01-digital-sea-坠入数字海` 做回归（截同样时刻 PNG 做像素对比，应完全一致）

## 3. 动态语言（详见 design-system.md）
- 动作重叠接力（下一动作在上一动作 60–70% 时开始）；动势接力（方向一致地传递）；全片主方向左→右/顺时针
- 用速度变化代替停顿；只留 1–2 处静止
- 流动段匀速；缓动统一：位移 `power3.inOut`、到达 `expo.out`、弹出 `back.out(1.4)`
- 动作克制：主体不旋转、不缩放、不震屏、不闪白；次级动作只做轻微回弹/轻摆
- 镜头：固定等距机位 + 全程 4–5% 极轻推镜
- 白底、等距网格、系列蓝绿、**无任何文字**；远淡近实；群体元素中心密外围疏 + 外围半透明
- **技术栈只许一套**：Canvas 2D 平涂，不做 3D 渲染（无光照/材质/透视）；3D 数学可以算位置，落笔必须平涂
- 深海主题 UI / 遥测卡 / 点阵鳐鱼：另见 `.claude/skills/deep-sea-ui/SKILL.md`
- 蛋白质 / 分子做成乐高积木拼装（离线 three.js 烘焙，路线 B 例外）：另见 `.claude/skills/lego-molecule/SKILL.md`

## 4. 评审循环
- 每次改完：`pnpm frames --project <名>`（或指定时刻）出联系表，**自己先读图检查**再汇报
- 汇报格式：改了什么（对应用户原话）→ 时间线表 → 可调参数在哪 → 2–3 个待确认点
- 局部细节用 PIL 裁剪放大看（胶囊质感、花型等）

## 5. 导出（仅在用户明确要求时）
- `pnpm export --project <名> [--format card|wide|square|story]` → `exports/<名>/…-v<n>.mp4`（自动编号不覆盖）
- 导出后必须验证：`pnpm sheet <mp4> --every 1`，确认时长、分辨率、画面与原型一致，再告诉用户路径

## 5.2 配乐（用户要求时）
- 没有现成音乐素材时，用 `core/audio/synth.js` 原创合成（确定性、无版权）：在项目里写 `music.js`，用 `renderScore(duration, a => {...}, { gain })`，音符时刻对齐 ACTS，声像跟随画面运动方向
- `main.js` 里 `mountStage({ ..., music })` → 页面出现「▶ 带配乐播放」，导出自动带 AAC 音轨
- 验证：`afinfo <mp4>` 确认音轨；在 Chrome 里 decodeAudioData 逐秒算 RMS/峰值，峰值控制在 0.6–0.8
- 用户给了音乐文件时：放 `references/` 或项目 `source/`，在 music.js 里 fetch + decodeAudioData 后返回 AudioBuffer

## 5.5 定稿
- 用户确认定稿后：README 标题加「· 已定稿」，提交，并打 tag `<文件夹名>-v<n>`（如 `02-tulip-garden-v1`），根 README 项目列表同步

## 6. 已踩过的坑
- `tl.duration(x)` 会改 timeScale → 整片被压缩；片长用 `finish()` 占位
- `core/math.js` 的 `ss`（smoothstep）**不限制输入范围**：输入超出 0–1 数值会爆炸（负数尤其）。用 `ss(clamp(x))`，或在文件里定义 `const sm = x => ss(clamp(x))` 一律用 sm。症状：某个量在时间轴某段突然飞掉（07 的翅膀角度就这样变成一条竖线）
- `ctx.save()` 里改 `globalAlpha` 后忘了重置 → 后面整片发白；每个绘制函数开头显式设 `globalAlpha`
- 在 `ctx.scale` 里画渐变，坐标要用局部坐标，否则渐变错位
- 白底上 `lighter` 叠加会消失；白底一律 `source-over`
- 多个半透明部件叠在一起会透出深色 → 先画到离屏 canvas，再整体降不透明度
- Figma 导出 Lottie 会把复杂填充栅格化成 1× 位图 → 用 SVG 原件替换（`tools/figma/`）
- 本地 Figma MCP 有日配额，不要逐节点批量调用；优先让用户导出 SVG / Lottie
- JS 把 `9.0` 写成 `9`：按时间生成文件名时注意
- 跑工具时 dev server 不在也没关系，`tools/lib/common.mjs` 会临时起一个
