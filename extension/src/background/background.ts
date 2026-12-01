import browser from "webextension-polyfill";
import { hostnameOf, isSupportedPageUrl } from "../shared/url";

const PAGE_MENU_ID = "atlas-add-page";
const LINK_MENU_ID = "atlas-add-link";

async function registerMenus(): Promise<void> {
  await browser.contextMenus.removeAll();
  browser.contextMenus.create({
    id: PAGE_MENU_ID,
    title: "添加到 Atlas",
    contexts: ["page"],
  });
  browser.contextMenus.create({
    id: LINK_MENU_ID,
    title: "添加到 Atlas",
    contexts: ["link"],
  });
}

function refreshMenus(): void {
  void registerMenus().catch(() => undefined);
}

browser.runtime.onInstalled.addListener(refreshMenus);
browser.runtime.onStartup.addListener(refreshMenus);

// 开发时重载扩展可能不触发 onInstalled，先清理再建可避免重复
refreshMenus();

browser.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId !== PAGE_MENU_ID && info.menuItemId !== LINK_MENU_ID) return;

  const targetUrl = info.linkUrl ?? info.pageUrl;
  if (!targetUrl || !isSupportedPageUrl(targetUrl)) return;

  const title = (hostnameOf(info.pageUrl) || hostnameOf(targetUrl)).slice(0, 120);

  const params = new URLSearchParams({ url: targetUrl, title });
  void browser.tabs.create({
    url: browser.runtime.getURL(`popup.html?${params.toString()}`),
  });
});
