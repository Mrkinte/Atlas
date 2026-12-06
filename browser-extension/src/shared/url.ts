export function normalizeUrl(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  url.hash = "";
  return url.toString();
}

export function isSupportedPageUrl(input: string | null | undefined): boolean {
  return normalizeUrl(input) !== null;
}

export function hostnameOf(input: string | null | undefined): string {
  if (!input) return "";
  try {
    return new URL(input).hostname;
  } catch {
    return "";
  }
}

export function originOf(input: string | null | undefined): string {
  if (!input) return "";
  try {
    return new URL(input).origin;
  } catch {
    return "";
  }
}

export interface AddPageTarget {
  url: string;
  title: string;
}

const MAX_MENU_TITLE_LENGTH = 120;

/** 右键菜单通过查询参数传值，标题缺失或非法地址时回退到当前标签页 */
export function parseAddPageTarget(search: string): AddPageTarget | null {
  const params = new URLSearchParams(search);
  const url = normalizeUrl(params.get("url"));
  if (!url) return null;

  const rawTitle = params.get("title")?.trim() ?? "";
  const title = (rawTitle || hostnameOf(url) || url).slice(0, MAX_MENU_TITLE_LENGTH);
  return { url, title };
}
