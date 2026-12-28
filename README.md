# MG Studio

用代码做 MG 动画：**Figma 素材 → GSAP 网页原型（可拖动评审）→ 逐帧导出 MP4**。
白底等距 2.5D、系列蓝绿、无文字。规范见 [docs/design-system.md](docs/design-system.md)。

## 快速开始
```bash
pnpm install
pnpm dev                                     # http://localhost:5173/projects/<项目>/
pnpm new my-anim --title "我的动画"           # 从模板新建项目 → projects/03-my-anim（自动编号）
pnpm frames --project my-anim                # 关键帧联系表（不给时刻 = 每幕自动取 2 帧）
pnpm frames --project my-anim 0.5 3 6 9      # 指定时刻
pnpm export --project my-anim --format card  # 导出 MP4（自动 -v1 -v2 编号，不覆盖）
pnpm sheet references/xxx.mp4 --every 0.25   # 参考视频 / 成片 → 抽帧联系表
```
画幅：`card` 1080×1244（默认，Figma 165×190 比例）· `wide` 1920×1080 · `square` 1080×1080 · `story` 1080×1920

## 目录
```
core/                  所有项目共用的引擎（改这里 = 改所有项目，改前跑一遍回归）
  stage.js             页面外壳：画布、画幅、幕跳转、GSDevTools、renderAt、MP4 导出钩子
  timeline.js          createTimeline(S, ACTS) → T() / hit() / finish()
  export.js            WebCodecs H.264 + mp4-muxer，逐帧确定性编码
  iso.js               等距投影 createIso() + 网格地面 drawIsoGrid()
  math.js              rng(seed)、缓动、clamp/lerp、rgba
  sprites.js           0/1 字形与柔光缓存
  audio/synth.js       离线合成配乐：pad / pluck / bell / glock / wind，确定性、无版权
  elements/            可复用元素：tulip / garden / petal / pill / capsule-surface
                       stingray（点阵鳐 + 骨骼，light/deep 两套配色）/ shark / butterfly / leg / jelly
  mesh/                glTF 读取（glb）+ 网格烘焙成平涂位图
  palette.js           系列配色
projects/
  _template/           新项目模板（pnpm new 复制它）
  01-digital-sea-坠入数字海/  《坠入数字海》胶囊 → ∞ → 郁金香花园（15s，已定稿 · tag 01-digital-sea-v1）
  02-tulip-garden-郁金香花园/ 《郁金香花园》风过花海 → 一步一脚印（8s，已定稿 · tag 02-tulip-garden-v1）
  _archive/            早期原型：Figma 9.2s GSAP 复刻、Lottie 播放器
tools/
  new-project / keyframes / export-video / contact-sheet .mjs
  figma/               Figma 素材处理：MCP 客户端、SVG 拆层（胶囊/郁金香）、Lottie 位图换矢量
docs/design-system.md  视觉 + 动态规范（含用户偏好）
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

## 环境
Node ≥ 20 · pnpm · macOS Chrome（`CHROME_PATH` 可覆盖）。不需要 ffmpeg。
Figma 读取：Figma 桌面版开启 Dev Mode MCP（`.mcp.json` 已配置 `http://127.0.0.1:3845/mcp`）。

## 项目管理约定
- 文件夹：`两位编号-英文短名-中文标题`（`pnpm new` 自动编号并带上 `--title`），例：`18-butterfly-garden-蝶舞花园`
- 定稿：打 git tag `<文件夹名>-v<n>`，例：`git tag 02-tulip-garden-v1`（tag 仍用英文短名，不含中文）。之后改了再定稿就打 `-v2`
  - 回看某次定稿：`git show 02-tulip-garden-v1:projects/02-tulip-garden-郁金香花园/timeline.js`
  - 原样重出旧版视频：`git worktree add ../old 02-tulip-garden-v1` → 在 `../old` 里 `pnpm export --project 02-tulip-garden-郁金香花园`
- 改 `core/` 后，对所有已定稿项目截同样时刻对比，应完全一致
- 查看所有定稿：`git tag -l`
