import * as naiveUi from "naive-ui";
import * as vue from "vue";
import { registerCard } from "@/cards/registry";
import type { CardPlugin } from "@/cards/types";

declare global {
  interface Window {
    AtlasCardRuntime?: {
      vue: typeof vue;
      naiveUi: typeof naiveUi;
      register: (plugin: CardPlugin) => boolean;
    };
  }
}

// 扩展包以 IIFE 形式构建，vue 与 naive-ui 走这里的全局实例，
// 保证扩展组件与宿主共用同一套响应式与主题上下文
window.AtlasCardRuntime = { vue, naiveUi, register: registerCard };
