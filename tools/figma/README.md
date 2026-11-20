# tools/figma —— Figma 素材处理

| 脚本 | 做什么 | 用法 |
|---|---|---|
| `mcp.py` | 直连本地 Figma Dev Mode MCP（绕过工具输出截断，拿完整数据） | `python3 -I mcp.py get_design_context '{"nodeId":"584:101323","forceCode":true}' out.json` |
| `extract-pill.py` | 从画板 SVG 拆出胶囊左右两半 + 800 个 0/1 原始字形 → `pill.json` | `python3 -I tools/figma/extract-pill.py projects/01-digital-sea/source/frame-584-101323.svg projects/01-digital-sea/assets/pill.json` |
| `extract-tulip.py` | 郁金香 SVG 按图层拆成 `[[d, fill], …]` | 同上格式 |
| `cut-capsule-svgs.py` | Lottie 里被栅格化成 1× 小 PNG 的图层 → 从 SVG 原件裁出同尺寸矢量替换 | 见文件头注释 |
| `svgbounds.py` | SVG 路径包围盒（含三次贝塞尔极值），供上面脚本用 | — |

## 经验
- **Figma 导出 Lottie 会把复杂填充栅格化**（多层渐变、混合模式、偏心径向渐变）成 1× 小位图，放大就糊 → 用 `cut-capsule-svgs.py` 的思路换成 SVG。
- **mix-blend-mode: lighten 叠在白底上**：单独拿出来渲染要在形状里垫一层白，否则描边变实心蓝。
- 本地 MCP 有调用配额（超了会「Rate limit exceeded, try again tomorrow」）：**不要逐节点批量调用**，优先让用户直接导出 SVG / Lottie。
- `get_motion_context` 递归一次最多返回 500 个节点；`get_design_context` 走 `mcp.py` 可拿到完整（MB 级）结果。
- 解包 `.lottie`：`mkdir -p out && unzip -o file.lottie -d out`（`animations/animation.json` + `images/`）。
