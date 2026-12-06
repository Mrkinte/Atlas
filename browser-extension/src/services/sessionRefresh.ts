import { AtlasError, type AuthSession } from "../shared/types";
import { createAtlasClient } from "./atlasClient";
import { hasHostPermission } from "./permissions";
import * as storage from "./storage";

/**
 * 在后台上下文中执行一次刷新令牌轮换。
 * 只有后端明确返回 401（令牌无效）时才清理本地会话；
 * 网络、超时、429、5xx 等临时错误保留登录态，交由页面提示稍后重试。
 */
export async function refreshStoredSession(): Promise<AuthSession> {
  const stored = await storage.getSession();
  if (!stored) throw new AtlasError("unauthorized", "登录已过期，请重新登录");

  const serverUrl = await storage.getServerUrl();
  if (!serverUrl) throw new AtlasError("invalidServerUrl", "请先配置服务器地址");

  const client = createAtlasClient({
    baseUrl: serverUrl,
    hasPermission: () => hasHostPermission(serverUrl),
  });

  let session: AuthSession;
  try {
    session = await client.post<AuthSession>(
      "/api/auth/extension/refresh",
      { refreshToken: stored.refreshToken },
      { auth: false },
    );
  } catch (error) {
    // 仅令牌确实失效时登出，临时性错误不能把用户踢下线
    if (error instanceof AtlasError && error.code === "unauthorized") {
      await storage.clearSession();
    }
    throw error;
  }

  if (!session?.accessToken || !session.refreshToken) {
    throw new AtlasError("server", "服务器返回的登录信息无效");
  }

  await storage.setSession(session);
  return session;
}
