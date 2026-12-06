import { shallowRef } from "vue";
import type { CardPlugin } from "@/cards/types";

// 整体替换 Map 而不是原地增删，模板里的 getCardPlugin 才能在运行期安装扩展后重新渲染
const registry = shallowRef<Map<string, CardPlugin>>(new Map());
const builtInNames = new Set<string>();

function setCard(plugin: CardPlugin) {
  const next = new Map(registry.value);
  next.set(plugin.name, plugin);
  registry.value = next;
}

export function registerBuiltInCard(plugin: CardPlugin) {
  builtInNames.add(plugin.name);
  setCard(plugin);
}

/** 扩展卡片入口调用；与内置卡片重名时拒绝，避免覆盖编译期组件 */
export function registerCard(plugin: CardPlugin): boolean {
  if (builtInNames.has(plugin.name)) {
    console.warn(`[cardRegistry] ${plugin.name} 与内置卡片重名，已忽略`);
    return false;
  }

  if (registry.value.has(plugin.name)) {
    console.warn(`[cardRegistry] 重复注册: ${plugin.name}，后者覆盖前者`);
  }

  setCard(plugin);
  return true;
}

export function isBuiltInCard(name: string): boolean {
  return builtInNames.has(name);
}

export function unregisterCard(name: string): boolean {
  if (builtInNames.has(name) || !registry.value.has(name)) return false;

  const next = new Map(registry.value);
  next.delete(name);
  registry.value = next;
  return true;
}

export function getCardPlugin(name: string): CardPlugin | undefined {
  return registry.value.get(name);
}

export function listCardPlugins(): CardPlugin[] {
  return [...registry.value.values()];
}
