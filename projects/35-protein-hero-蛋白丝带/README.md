# 蛋白丝带

> 项目简报（开工前填好，后续每轮决定都追加到「决定记录」）

## 简报
- **一句话故事**：复刻 proteinbase 竞赛页（Anthropic × Adaptyv 2026，pMHC 挑战）hero 区——深色底上，左侧蛋白质以 ASCII 字符场呈现、右侧是实体丝带（PDB 7OW6，KRAS G12D 肽 + HLA-A\*11:01 + β2M），四角浮着 HUD 数据面板（01 SPR / 02 96-WELL / 03 SEC-HPLC / 04 Cα DISTANCE）。
- **时长 / 画幅**：10 s（前 1.33 s 残基描出，之后持续旋转）· 新画幅 `hero` 1064×766（= 用户截图的 device 尺寸，比例 1.389:1）
- **参考**：`source/reference.png`（用户提供的原页面截图 1064×766，Display P3）
- **素材**：
  - `source/hero-binder.bin`、`source/hero-target-backbone.bin`：原页面 `/structures/9f173095.../hero-{binder,target-backbone}.bin`（PDB 7OW6 的两个网格）
  - `assets/ca-1brs.json`：04 面板的数据源，1BRS 的 25 个 Cα 坐标（取自原页面模块 825684）
  - `assets/frames/f_000.webp … f_299.webp` + `meta.json`：构建期烘焙的蛋白动画帧序列（1064×766 WebP 带 alpha，10 s @ 30 fps，300 帧 ≈ 23 MB），由 `node tools/build-protein-hero.mjs` 生成
- **风格约束**：本项目破例不走「Canvas 2D 平涂」——用户批准路线 B：构建期用原页面同一套 three.js 管线离线烘焙（见 `bake.js`），运行时 Canvas 2D 只 drawImage + 叠 HUD。

## 复刻要点（实测对齐）
- 背景 `#10121d`。
- 蛋白层：烘焙画布 635×400 CSS @dpr2 = 1270×800，放在 1064×766 画面的 `(-140, -16)`（device px）。
  - 姿态与后处理着色器时钟 `pose = 13.8 s`（截图对应时刻，见 `scene.js` CONFIG.frame）。
- HUD 层：画布 577.9×435 CSS @dpr2 = 1156×870，放在 `(-23.9, -15.5)`；颜色 `rgb(13,162,231)`；CSS 遮罩 `radial-gradient(ellipse at center, #000 40%, transparent 90%)`（farthest-corner）。
  - 面板时钟 `hud = 16.77 s`（与 3D 场景时钟独立，原页面 HUD 从挂载起算、3D 场景晚约 3 s 起算）。
  - 面板：01 SPR（周期 13 s）、02 96-WELL（15 s）、03 SEC-HPLC（16 s）、04 Cα DISTANCE（14 s）。
- 构建期文件：`bake.html` / `bake.js`（three.js r186，仅构建期用，`three` 是 devDependency）；运行时 `scene.js` 不依赖 three。
- 当前版本只做蛋白质动画：背景四角 HUD 面板已从 scene.js 去掉，代码移到 `hud.js`（未引入，需要时再恢复）。

## 分镜（与 timeline.js 的 ACTS 对应）
| 幕 | 时间 | 画面 | 和上一幕怎么接 |
|---|---|---|---|
| 出现 | 0–1.33 s | 残基按序列逐段描出（原页面 intro：introTime 0→2 @1.5/s），字符同时打散重排 | — |
| 旋转 | 1.33–10 s | 丝带持续旋转（0.36 rad/s）+ 轻微俯仰/侧倾摆动，ASCII 与实体的分界线缓慢摆动 | 描出完成的瞬间接上旋转 |

## 决定记录
- 2026-12-23：路线选择——用户选 B（离线烘焙 three.js 帧，运行时 Canvas 2D 合成），破例于「只做 Canvas 2D 平涂」的仓库约束。
- 2026-12-23：姿态时刻反推——以参考截图做归一化互相关，B = 13.8 s（corr 0.949，位移 (24, 8) CSS）；HUD 时钟 16.77 s（由 96-WELL 填充进度 0.506 / SEC-HPLC 曲线 0.22 / Cα 扫描带第 6 行 三处独立对上）。
- 2026-12-23：新增画幅 `hero: [1064, 766]`（core/stage.js），与截图 1:1。
- 2026-12-23：参考截图为 Display P3 编码（ICC 实测），raw 数值比 sRGB 少饱和；scene.js 按 sRGB 正确值渲染（颜色管理后与原页一致）。
- 2026-12-23：用户要「只要蛋白质动画，背景那些去掉，动态预览」→ HUD 拆到 `hud.js` 不再绘制；烘焙 10 s @ 30 fps 帧序列（WebP q0.82，~78 KB/帧），`preview.html` 改为循环播放 + 暂停/拖动；`timeline.js` 改为 出现(0) / 旋转(1.33) / 结束(10)。
- 2026-12-23：试做过一版深海 UI 风格 HUD 静帧（玻璃遥测卡 + 冰蓝等宽读数），用户看后否决——「还是不要 hud 风格」；mockup 文件已删除，项目维持纯蛋白质动画（即已导出的 `exports/35-protein-hero-蛋白丝带/蛋白丝带-hero-1064x766-10s-v1.mp4`）。
- 待定：最终片长与帧率（当前 10 s @ 30 fps；导出走 60 fps 时每帧会重复 2 次，必要时改烘焙 60 fps）。
- 2026-12-26：确认走方案 3（极简一控小卡）。原站 hero 后处理其实是三层介质——ASCII 字符场 / Sketch 轮廓线稿 / 实体 Ribbon；中间 Sketch 即「更细的结构层」。`bake.js` 增加 `forceMode`（-1 混合 · 0/1/2 纯态），静帧在 `assets/modes/{ascii,sketch,ribbon}.webp`；方案静帧页 `schemes.html`。
- 2026-12-26：交互页 `tabs.html` —— 方案 3 小卡 + Display 三 tab；各层 10 s @ 30 fps 循环（`assets/modes/{ascii,sketch,ribbon}/`），切 tab 共享时钟不断姿态。
- 乐高积木方向（试做中，待确认）：
  - v1 体素化（表面打格子，单一 1×1/1×2 砖）→ 用户否决：「像素化，看不出蛋白质形态；积木样式单一；没有质感，要透明玻璃质感」。
  - v2 沿主链摆件（按残基取中心线 + 丝带 PCA 朝向，螺旋/折叠/loop 用不同零件），半透明玻璃（BatchedMesh 前后两遍 + 远近排序 + 菲涅尔边缘）→ 用户指出「很细，立不起来，不符合物理」。
  - v3 展品式（用户选定，并要求「要有设计感」）：链加粗（loop 2×2 圆砖直段 + 球关节转向）、约每 22 Å 一根透明圆砖支撑柱（落在展台或下方先搭好的链段上，拼装顺序自洽）、圆形深色展台 + 青色边线、微俯视转台；蓝色玻璃为主，肽链琥珀色唯一暖色。→ 用户：「为什么做得这么奇怪且不像」，给了参考（Epigenomes 2026-12 封面《Building the functional genome》乐高动画：图标化、不透明亮色塑料、浅底棚拍光、弯曲砖 + 凸点、一块关键砖强调色、积木翻转落下）。
  - v4 插画式（平台 + 两条轨道 + 两团积木块）→ 用户：「一点细节也没有，就是一块，和之前的方案结合」。
  - v5 丝带积木（当前）：沿真实丝带扫掠弯曲砖，构图 / 旋转同原 hero；螺旋 = 2×2 圆砖圆柱、折叠 = 厚板 + 箭头、loop = 顶面带凸点弯管；按结构域饱和乐高色；默认浅底（`?bg=dark` 深底）。中途用户问「你确定这还是乐高积木吗」——薄丝带 + 小凸点那版确实不像，已加粗（S = 2 Å）、加凸点、换饱和色。`lego.js` / `node tools/_lego35.mjs` → `assets/lego/`，预览 `lego-preview.html`。
  - v5 + 透明支架（用户：「加上一些透明的支架，符合物理立得住」）：约每 30 Å（`?span=`）一根透明玻璃圆砖柱（物理透射，不投影），正下方有先搭好的零件就落在它上面、否则落到圆形底板；挡在下面的若是后搭的零件就换支点；有底座时姿态只绕竖直轴转（原 hero 转速），镜头俯视 16°，画面居中。`?support=0` 回到无支架、原 hero 姿态。
  - 用户：「背景改为黑色，画幅统一，导出 mp4」→ 默认背景改为 #10121d（与原 hero 及已导出两支一致，`?bg=light` 浅底），透明柱在深底补冰蓝内发光；画幅 1064×766 · 10 s · 30 fps；导出 `node tools/_export35lego.mjs` → `exports/35-protein-hero-蛋白丝带/蛋白丝带-乐高-1064x766-10s-v1.mp4`（25 MB，H.264）。
  - 实现备注：弯曲件局部坐标系必须右手系（否则四元数换算出错、零件转飞）；几百个不同几何用逐块 Mesh，不用 BatchedMesh。
