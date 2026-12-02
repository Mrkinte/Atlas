import browser from "webextension-polyfill";
import { refreshStoredSession } from "../services/sessionRefresh";
import {
  AUTH_REFRESH_MESSAGE,
  AtlasError,
  type AuthRefreshResponse,
  type AuthSession,
  type SerializedAtlasError,
} from "../shared/types";
import { hostnameOf, isSupportedPageUrl } from "../shared/url";

const PAGE_MENU_ID = "atlas-add-page";
const LINK_MENU_ID = "atlas-add-link";

// 所有页面上下文的刷新都汇总到这里，天然串行，避免并发轮换触发重放检测
let refreshPromise: Promise<AuthSession> | null = null;

function serializeError(error: unknown): SerializedAtlasError {
  if (error instanceof AtlasError) {
    return {
      code: error.code,
      message: error.message,
      status: error.status,
      retryAfter: error.retryAfter,
      serverCode: error.serverCode,
      isReadonly: error.isReadonly,
    };
  }

  return {
    code: "unknown",
    message: error instanceof Error && error.message ? error.message : "刷新登录状态失败",
  };
}

function refreshOnce(): Promise<AuthSession> {
  if (!refreshPromise) {
    refreshPromise = refreshStoredSession().finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
}

browser.runtime.onMessage.addListener((message: unknown) => {
  if (
    typeof message !== "object" ||
    message === null ||
    (message as { type?: unknown }).type !== AUTH_REFRESH_MESSAGE
  ) {
    return undefined;
  }

  return refreshOnce().then(
    (session): AuthRefreshResponse => ({ ok: true, session }),
    (error: unknown): AuthRefreshResponse => ({ ok: false, error: serializeError(error) }),
  );
});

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
