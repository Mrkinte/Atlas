import { needsAccessTokenRefresh } from "../shared/session";
import { AtlasError, type AuthSession } from "../shared/types";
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

  await storage.setSession(session);
  return session;
}

async function performRefresh(): Promise<AuthSession> {
  const stored = await storage.getSession();
  if (!stored) throw sessionExpired();

  const client = await createPublicClient();

  try {
    const session = await client.post<AuthSession>(
      "/api/auth/extension/refresh",
      { refreshToken: stored.refreshToken },
      { auth: false },
    );

    if (!session?.accessToken || !session.refreshToken) {
      throw sessionExpired();
    }

    await storage.setSession(session);
    return session;
  } catch {
    await storage.clearSession();
    throw sessionExpired();
  }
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
  const session = await storage.getSession();
  if (!session) throw sessionExpired();

  if (needsAccessTokenRefresh(session.accessTokenExpiresAt)) {
    return (await refresh()).accessToken;
  }

  return session.accessToken;
}

export async function logout(): Promise<void> {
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
