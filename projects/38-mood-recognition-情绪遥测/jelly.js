// 点阵水母已提炼到 core/elements/jelly.js；38 用深海冰蓝主题（其余参数不变）。
export * from "../../core/elements/jelly.js";
import { drawJelly as coreDrawJelly } from "../../core/elements/jelly.js";
export const drawJelly = (ctx, x, y, R, o = {}) => coreDrawJelly(ctx, x, y, R, { theme: "ice", ...o });
