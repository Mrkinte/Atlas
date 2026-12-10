import browser from "webextension-polyfill";
import { needsAccessTokenRefresh } from "../shared/session";
import {
  AUTH_REFRESH_MESSAGE,
  AtlasError,
  type AuthRefreshResponse,
  type AuthSession,
} from "../shared/types";
import { createAtlasClient, type AtlasClient } from "./atlasClient";
import { hasHostPermission } from "./permissions";
import * as storage from "./storage";

let refreshPromise: Promise<AuthSession> | null = null;

function sessionExpired(): AtlasError {
  return new AtlasError("unauthorized", "登录已过期，请重新登录");
}

async function requireServerUrl(): Promise<string> {
  const serverUrl = await storage.getServerUrl();
  if (!serverUrl) {
    throw new AtlasError("invalidServerUrl", "请先配置服务器地址");
  }
  return serverUrl;
}

export async function createPublicClient(): Promise<AtlasClient> {
  const baseUrl = await requireServerUrl();
  return createAtlasClient({
    baseUrl,
    hasPermission: () => hasHostPermission(baseUrl),
  });
}

export async function createSessionClient(): Promise<AtlasClient> {
  const baseUrl = await requireServerUrl();
  const extensionToken = await storage.getExtensionToken();

  // 令牌模式没有刷新能力，直接把它作为 Bearer
  if (extensionToken) {
    return createAtlasClient({
      baseUrl,
      getAccessToken: () => storage.getExtensionToken(),
      hasPermission: () => hasHostPermission(baseUrl),
    });
  }

  return createAtlasClient({
    baseUrl,
    getAccessToken: ensureAccessToken,
    refreshAccessToken: async () => (await refresh()).accessToken,
    hasPermission: () => hasHostPermission(baseUrl),
  });
}

export async function loadSession(): Promise<AuthSession | null> {
  return storage.getSession();
}

export async function login(username: string, password: string): Promise<AuthSession> {
  const client = await createPublicClient();

  let session: AuthSession;
  try {
    session = await client.post<AuthSession>(
      "/api/auth/extension/login",
      { username, password },
      { auth: false },
    );
  } catch (error) {
    if (error instanceof AtlasError && error.code === "unauthorized") {
      throw new AtlasError("unauthorized", "用户名或密码不正确");
    }
    throw error;
  }

  if (!session?.accessToken || !session.refreshToken) {
    throw new AtlasError("unknown", "服务器返回的登录信息无效");
  }

  // 账号密码登录与扩展令牌二选一，避免旧令牌继续生效
  await storage.setExtensionToken(null);
  await storage.setSession(session);
  return session;
}

/** 校验并保存 Atlas 生成的长期扩展令牌 */
export async function loginWithToken(token: string): Promise<string> {
  const trimmed = token.trim();

  if (!trimmed) throw new AtlasError("badRequest", "请输入扩展令牌");

  const baseUrl = await requireServerUrl();
  const client = createAtlasClient({
    baseUrl,
    getAccessToken: async () => trimmed,
    hasPermission: () => hasHostPermission(baseUrl),
  });

  const status = await client.get<{ isAuthenticated?: boolean; username?: string | null }>(
    "/api/auth/status",
  );

  if (!status?.isAuthenticated) {
    throw new AtlasError("unauthorized", "扩展令牌无效或已失效，请在 Atlas 重新生成");
  }

  await storage.clearSession();
  await storage.setExtensionToken(trimmed);

  return status.username || "扩展令牌";
}

async function performRefresh(): Promise<AuthSession> {
  const stored = await storage.getSession();
  if (!stored) throw sessionExpired();

  let response: AuthRefreshResponse;
  try {
    // 统一交给后台串行执行，避免多个页面并发轮换同一刷新令牌
    response = (await browser.runtime.sendMessage({
      type: AUTH_REFRESH_MESSAGE,
    })) as AuthRefreshResponse;
  } catch {
    // 后台不可达不代表登录失效，保留会话
    throw new AtlasError("network", "无法刷新登录状态，请稍后重试");
  }

  if (!response || typeof response !== "object" || !("ok" in response)) {
    throw new AtlasError("unknown", "刷新登录状态失败，请稍后重试");
  }

  if (response.ok) return response.session;

  const { error } = response;
  throw new AtlasError(error.code, error.message, {
    status: error.status,
    retryAfter: error.retryAfter,
    serverCode: error.serverCode,
    isReadonly: error.isReadonly,
  });
}

export function refresh(): Promise<AuthSession> {
  if (!refreshPromise) {
    refreshPromise = performRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export async function ensureAccessToken(): Promise<string> {
  const extensionToken = await storage.getExtensionToken();
  if (extensionToken) return extensionToken;

  const session = await storage.getSession();
  if (!session) throw sessionExpired();

  if (needsAccessTokenRefresh(session.accessTokenExpiresAt)) {
    return (await refresh()).accessToken;
  }

  return session.accessToken;
}

export async function logout(): Promise<void> {
  const extensionToken = await storage.getExtensionToken();
  if (extensionToken) {
    // 令牌模式没有服务端会话，本地清除即可
    await storage.setExtensionToken(null);
    return;
  }

  const stored = await storage.getSession();
  if (!stored) return;

  try {
    const serverUrl = await storage.getServerUrl();
    if (serverUrl) {
      const client = createAtlasClient({
        baseUrl: serverUrl,
        hasPermission: () => hasHostPermission(serverUrl),
      });
      await client.post(
        "/api/auth/extension/logout",
        { refreshToken: stored.refreshToken },
        { auth: false },
      );
    }
  } catch {
    // 后端不可达也要完成本地登出
  } finally {
    await storage.clearSession();
  }
}
