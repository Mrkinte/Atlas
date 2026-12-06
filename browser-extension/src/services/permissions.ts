import browser from "webextension-polyfill";

export function hostPermissionPattern(origin: string): string {
  return `${origin}/*`;
}

export async function hasHostPermission(origin: string): Promise<boolean> {
  try {
    return await browser.permissions.contains({ origins: [hostPermissionPattern(origin)] });
  } catch {
    return false;
  }
}

export async function requestHostPermission(origin: string): Promise<boolean> {
  try {
    return await browser.permissions.request({ origins: [hostPermissionPattern(origin)] });
  } catch {
    return false;
  }
}
