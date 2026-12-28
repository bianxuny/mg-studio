# MG Studio

用代码做 MG 动画：**Figma 素材 → GSAP 网页原型（可拖动评审）→ 逐帧导出 MP4**。
白底等距 2.5D、系列蓝绿、无文字；全部画面都是 Canvas 2D 平涂，`render(t)` 纯函数，逐帧可复现。

![坠入数字海](docs/gallery/01-digital.jpg)

## 效果预览

> 全量 40 个项目的 3 帧效果条 → **[docs/GALLERY.md](docs/GALLERY.md)**（`pnpm gallery` 可重新生成）

<table>
  <tr>
    <td><img src="docs/gallery/26-stingray.jpg" width="400" /><br><b>26 遥测鳐</b> · 点阵半调 + 波动鳍 + 遥测 HUD</td>
    <td><img src="docs/gallery/30-dive.jpg" width="400" /><br><b>30 深潜小卡</b> · 玻璃遥测卡 + 点阵鱼视窗</td>
  </tr>
  <tr>
    <td><img src="docs/gallery/19-bone.jpg" width="400" /><br><b>19 骨骼开花</b> · 胸廓 + 爬山虎</td>
    <td><img src="docs/gallery/22-reed.jpg" width="400" /><br><b>22 芦苇荡</b> · 金色时刻 + 白绒</td>
  </tr>
  <tr>
    <td><img src="docs/gallery/33-jelly.jpg" width="400" /><br><b>33 水母浮游</b> · 点阵水母仿生游动</td>
    <td><img src="docs/gallery/38-mood.jpg" width="400" /><br><b>38 情绪遥测</b> · 深海遥测台</td>
  </tr>
  <tr>
    <td><img src="docs/gallery/39-watch.jpg" width="400" /><br><b>39 表盘光束</b> · Apple Watch 表盘里循环遥测鳐</td>
    <td><img src="docs/gallery/40-touchbar.jpg" width="400" /><br><b>40 触控条光束</b> · MacBook Touch Bar 横带</td>
  </tr>
  <tr>
    <td><img src="docs/gallery/03-petal.jpg" width="400" /><br><b>03 花瓣成分子</b> · 花瓣凝聚成分子</td>
    <td><img src="docs/gallery/02-tulip.jpg" width="400" /><br><b>02 郁金香花园</b> · 风过花海</td>
  </tr>
</table>

## 安装

环境要求：**Node.js ≥ 20**、**pnpm**、**Google Chrome**（无头截图 / 导出视频用）。

```bash
git clone https://github.com/bianxuny/mg-studio.git
cd mg-studio
pnpm install
pnpm dev
```

打开 <http://localhost:5173/projects/01-digital-sea-坠入数字海/> 即可预览。

- 不需要 ffmpeg（导出用 WebCodecs H.264 + mp4-muxer）。
- Chrome 不在默认路径（macOS `/Applications/Google Chrome.app`）时：`CHROME_PATH=/path/to/chrome pnpm export ...`
- Figma 读取（可选）：Figma 桌面版开启 Dev Mode MCP，`.mcp.json` 已配好 `http://127.0.0.1:3845/mcp`。
- 预览页操作：`?t=3` 停在 3 秒 · 顶部下拉切幕 / 切画幅 · 空格播放暂停 · `?format=wide` 指定画幅。

## 常用命令

| 命令 | 作用 | 输出 |
|---|---|---|
| `pnpm dev` | 启动本地预览（Vite 5173） | — |
| `pnpm new my-anim --title "我的动画"` | 从 `projects/_template` 新建项目（自动编号） | `projects/03-my-anim/` |
| `pnpm frames --project my-anim` | 关键帧联系表（每幕自动取 2 帧） | `exports/<名>/frames/keyframes-*.jpg` |
| `pnpm frames --project my-anim 0.5 3 6 9` | 指定时刻的联系表 | 同上 |
| `pnpm export --project my-anim --format card` | 逐帧导出 MP4（自动 `-v1 -v2`，不覆盖） | `exports/<名>/<名>-card-1080x1244-<秒>s-v<n>.mp4` |
| `pnpm sheet references/x.mp4 --every 0.25` | 参考视频 / 成片抽帧联系表 | `exports/_sheets/*.jpg` |
| `pnpm gallery` | 重新生成效果图库 | `docs/gallery/*.jpg` |

画幅（`core/stage.js` 的 `FORMATS`）：
`card` 1080×1244（默认）· `wide` 1920×1080 · `square` 1080×1080 · `story` 1080×1920 · `poster` 1080×1350 · `hero` 1064×766 · `stage` 880×520 · `stage2x` 1760×1040 · `watch` 792×968 · `xhs` 1242×1660 · `touchbar` 2170×60 · `bar` 1920×720

## 案例：用 core 写一个动画

最小可运行案例：[examples/stingray-minimal/](examples/stingray-minimal/) —— 4 个文件、约 90 行：白底 + 等距网格 + 一条点阵鳐绕圈游。

```bash
pnpm dev → http://localhost:5173/examples/stingray-minimal/
```

核心只有几行：

```js
import { createRay, drawRay, CONFIG } from '../../core/elements/stingray.js';

const ray = createRay(CONFIG);            // 点阵数据在创建时一次算好

function render(t) {
  // …画白底和等距网格（drawIsoGrid）
  const pose = { x, z, alt, yaw, pitch, roll, amp, phase };
  drawRay(ctx, ray, pose, u, S, iso);     // 一条点阵鳐
}
```

更多参考：

- 完整定稿：[projects/01-digital-sea-坠入数字海/](projects/01-digital-sea-坠入数字海/)（结构、手法都可照抄）
- 深海 UI 规格：[.claude/skills/deep-sea-ui/SKILL.md](.claude/skills/deep-sea-ui/SKILL.md)
- 工作流：[.claude/skills/mg-animation/SKILL.md](.claude/skills/mg-animation/SKILL.md)

### core/elements 可复用元素

| 元素 | 文件 | 可调参数 | 用在 |
|---|---|---|---|
| 点阵鳐 + 骨骼 | `core/elements/stingray.js` | `theme: 'light' \| 'deep'`、`amp` 等 `CONFIG` | 26 / 28 / 30 / 31 / 32 / 37 / 38 / 40 / 41 |
| 双髻鲨 | `core/elements/shark.js` | `SHARK` | 32 / 36 / 37 |
| 花瓣蝴蝶 | `core/elements/butterfly.js` | `hues`（blue / purple / 红橙金绿青紫）、`mirror` | 07–15 / 18 |
| 腿骨 + 胸廓网格 | `core/elements/leg.js` | `sampleSkeleton` / `ribMesh` / `sampleMesh` | 19 / 25 |
| 点阵水母 | `core/elements/jelly.js` | `theme: 'pink' \| 'ice'`、`dot` 点径倍率 | 33 / 38 |
| 郁金香 / 花园 / 花瓣 / 药丸 / 胶囊 | `tulip.js` · `garden.js` · `petal.js` · `pill.js` · `capsule-surface.js` | — | 01 / 02 / 03 / 06 / 19 |

项目目录里的同名文件（如 `projects/26-stingray-遥测鳐/ray.js`）只是薄封装，只保留该项目的参数差异；改造型请改 `core/elements/`。

## 目录

```
core/                  所有项目共用的引擎（改这里 = 改所有项目，改前跑一遍回归）
  stage.js             页面外壳：画布、画幅、幕跳转、GSDevTools、renderAt、MP4 导出钩子
  timeline.js          createTimeline(S, ACTS) → T() / hit() / finish()
  export.js            WebCodecs H.264 + mp4-muxer，逐帧确定性编码
  iso.js               等距投影 createIso() + 网格地面 drawIsoGrid()
  math.js              rng(seed)、缓动、clamp/lerp、rgba
  sprites.js           0/1 字形与柔光缓存
  palette.js           系列配色
  audio/synth.js       离线合成配乐：pad / pluck / bell / glock / wind，确定性、无版权
  elements/            可复用元素：tulip / garden / petal / pill / capsule-surface
                       stingray（点阵鳐 + 骨骼，light/deep）/ shark / butterfly / leg / jelly
  mesh/                glTF 读取（glb）+ 网格烘焙成平涂位图
examples/
  stingray-minimal/    最小可运行案例（用 core/elements/stingray 画一条点阵鳐）
projects/
  _template/           新项目模板（pnpm new 复制它）
  01-digital-sea-坠入数字海/   《坠入数字海》胶囊 → ∞ → 郁金香花园（15s，已定稿 · tag 01-digital-sea-v1）
  02-tulip-garden-郁金香花园/  《郁金香花园》风过花海 → 一步一脚印（8s，已定稿 · tag 02-tulip-garden-v1）
  03-petal-molecule-花瓣成分子/ 花瓣成分子（8.6s，已定稿 · tag 03-petal-molecule-v1）
  26-stingray-遥测鳐/          点阵鳐 + 遥测 HUD（已定稿 · tag 26-stingray-v1）
  …共 40 个编号项目，效果见 docs/GALLERY.md
  _archive/            早期原型：Figma 9.2s GSAP 复刻、Lottie 播放器
tools/
  new-project / keyframes / export-video / contact-sheet / gallery .mjs
  figma/               Figma 素材处理：MCP 客户端、SVG 拆层（胶囊/郁金香）、Lottie 位图换矢量
docs/
  design-system.md     视觉 + 动态规范（含用户偏好）
  GALLERY.md           全量效果图库
  gallery/             图库图片（pnpm gallery 生成）
references/            参考视频
exports/               导出产物（不进 git）
```

## 每个项目的结构

| 文件 | 管什么 |
|---|---|
| `README.md` | 简报 + 分镜表 + 决定记录 |
| `timeline.js` | **节奏**：`ACTS`（幕 → 秒）、`createState()`、`buildTimeline()` |
| `scene.js` | **画面**：`createScene(canvas, S, F)` → `render(t)`，只依赖 t 与 S |
| `main.js` / `index.html` | 一行 `mountStage(...)`；传 `music` 即带配乐（导出时自动加 AAC 音轨） |
| `music.js`（可选） | 配乐乐谱：`renderScore(duration, api => …)`，按 ACTS 时刻对齐 |
| `source/` | Figma 导出原件（SVG / Lottie），只读 |
| `assets/` | 从原件提取出的数据（JSON），由 `tools/figma/*.py` 生成 |

## 硬规则

1. `render(t)` 必须是纯函数：随机用 `rng(seed)` 在创建时算好，**禁止** `Math.random()` / `Date.now()`。这样导出与预览逐帧一致。
2. 片长用 `finish()` 占位，**不要** `tl.duration(x)`（会改 timeScale，整片被压缩）。
3. 每次 `ctx.save()` 里改了 `globalAlpha` 都要在下一个绘制前重置，否则后面整片发白。
4. Figma 原件优先：能从 SVG 原样提取的不重画；位图层（Lottie 导出常见）换成矢量。
5. 技术栈只许一套：**Canvas 2D 平涂**，不做 3D 渲染 / 光照 / 材质 / 透视；3D 数学可以算位置，落笔必须平涂。

## 项目管理约定

- 文件夹：`两位编号-英文短名-中文标题`（`pnpm new` 自动编号并带上 `--title`），例：`18-butterfly-garden-蝶舞花园`
- 定稿：打 git tag `<文件夹名>-v<n>`，例：`git tag 02-tulip-garden-v1`（tag 仍用英文短名，不含中文）。之后改了再定稿就打 `-v2`
  - 回看某次定稿：`git show 02-tulip-garden-v1:projects/02-tulip-garden-郁金香花园/timeline.js`
  - 原样重出旧版视频：`git worktree add ../old 02-tulip-garden-v1` → 在 `../old` 里 `pnpm export --project 02-tulip-garden-郁金香花园`
- 改 `core/` 后，对所有已定稿项目截同样时刻对比，应完全一致
- 查看所有定稿：`git tag -l`
- 沉淀规则：同一实现出现 ≥ 3 次 → 提炼到 `core/elements/`，项目里只留薄封装（参数差异）
