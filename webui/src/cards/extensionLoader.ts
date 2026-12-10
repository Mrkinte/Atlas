import { listCardExtensions, type CardExtensionInfo } from "@/apis/modules/extensions.ts";
import { getCardPlugin, isBuiltInCard, unregisterCard } from "@/cards/registry.ts";
import { withBase } from "@/utils/basePath.ts";

const loadedVersions = new Map<string, string>();
let loadTask: Promise<void> | null = null;

function assetUrl(info: CardExtensionInfo, path: string): string {
  const segments = path.split("/").map(encodeURIComponent).join("/");
  return withBase(
    `/extensions/cards/${encodeURIComponent(info.name)}/${segments}?v=${encodeURIComponent(
      info.version,
    )}`,
  );
}

function injectStyle(info: CardExtensionInfo) {
  if (!info.style) return;

  const existing = findStyleLink(info.name);
  const href = assetUrl(info, info.style);

  if (existing) {
    if (existing.getAttribute("href") !== href) existing.href = href;
    return;
  }

  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.dataset.atlasCardExtension = info.name;
  document.head.appendChild(link);
}

function findStyleLink(name: string): HTMLLinkElement | undefined {
  return [...document.querySelectorAll<HTMLLinkElement>("link[data-atlas-card-extension]")].find(
    (link) => link.dataset.atlasCardExtension === name,
  );
}

function injectScript(info: CardExtensionInfo): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = assetUrl(info, info.entry);
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`加载扩展入口失败：${info.name}`));
    document.head.appendChild(script);
  });
}

async function loadOne(info: CardExtensionInfo) {
  if (isBuiltInCard(info.name)) {
    console.warn(`[cardExtension] ${info.name} 与内置卡片重名，已跳过`);
    return;
  }

  if (loadedVersions.get(info.name) === info.version) return;

  injectStyle(info);
  await injectScript(info);

  if (!getCardPlugin(info.name)) {
    throw new Error(`扩展入口未注册卡片：${info.name}`);
  }

  loadedVersions.set(info.name, info.version);
}

async function loadAll() {
  try {
    const { data, error } = await listCardExtensions();
    if (error) {
      console.warn(`[cardExtension] ${error}`);
      return;
    }
    if (!data?.length) return;

    // 只有实际安装了扩展才加载桥接模块，避免内置场景下载整包 naive-ui
    await import("@/cards/runtime");

    for (const info of data) {
      try {
        await loadOne(info);
      } catch (err) {
        console.warn(`[cardExtension] 加载 ${info.name} 失败:`, err);
      }
    }
  } catch (err) {
    // 列表请求或桥接模块加载失败不能中断启动流程
    console.warn("[cardExtension] 加载扩展卡片失败:", err);
  }
}

/** 启动时与设置页安装后调用；并发调用共享同一次加载 */
export function loadExtensionCards(): Promise<void> {
  if (!loadTask) {
    loadTask = loadAll().finally(() => {
      loadTask = null;
    });
  }
  return loadTask;
}

/** 重新拉取并加载，用于同版本覆盖安装后强制再执行一次入口脚本 */
export function reloadExtensionCards(): Promise<void> {
  loadedVersions.clear();
  return loadExtensionCards();
}

export function unloadExtensionCard(name: string) {
  loadedVersions.delete(name);
  unregisterCard(name);
  findStyleLink(name)?.remove();
}
