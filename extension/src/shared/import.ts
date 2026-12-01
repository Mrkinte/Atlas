import { normalizeUrl, originOf } from "./url";

export interface ImportSplit<T> {
  pending: T[];
  skipped: T[];
}

/**
 * 跳过重复时同时比较已有卡片与同批内重复的网址
 * 关闭跳过后完全按选中顺序创建
 */
export function splitImportCandidates<T extends { url: string }>(
  items: T[],
  existingUrls: Set<string>,
  skipExisting: boolean,
): ImportSplit<T> {
  if (!skipExisting) return { pending: [...items], skipped: [] };

  const seen = new Set(existingUrls);
  const pending: T[] = [];
  const skipped: T[] = [];

  for (const item of items) {
    const normalized = normalizeUrl(item.url);
    if (normalized && seen.has(normalized)) {
      skipped.push(item);
      continue;
    }

    pending.push(item);
    if (normalized) seen.add(normalized);
  }

  return { pending, skipped };
}

/**
 * 同一站点只请求一次图标：整批书签里同域网址可能很多，逐个请求会拖慢导入并堆出重复图片
 * 失败结果也缓存，避免同一站点反复超时
 */
export function createIconResolver(
  fetchIcon: (url: string) => Promise<string | null>,
): (url: string) => Promise<string | null> {
  const cache = new Map<string, Promise<string | null>>();

  return (url: string) => {
    const key = originOf(url) || normalizeUrl(url) || url;

    let pending = cache.get(key);
    if (!pending) {
      pending = fetchIcon(url).catch(() => null);
      cache.set(key, pending);
    }

    return pending;
  };
}
