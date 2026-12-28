// 遥测鳐（点阵机体 / 鳍波 / 尾巴 / 骨骼）已提炼到 core/elements/stingray.js。
// 本文件只保留本项目的参数差异，import "./ray.js" 的写法和导出名都不变。
export * from "../../core/elements/stingray.js";
import { CONFIG as BASE } from "../../core/elements/stingray.js";
export const CONFIG = { ...BASE, theme: "deep" };
