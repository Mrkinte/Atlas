import { computed, ref } from "vue";
import { createAtlasClient } from "../services/atlasClient";
import * as authSession from "../services/authSession";
import { hasHostPermission, requestHostPermission } from "../services/permissions";
import { getStoredServerUrl, saveServerUrl } from "../services/serverUrl";
import { clearSession, getExtensionToken } from "../services/storage";
import { describeAtlasError } from "../shared/errors";
import { normalizeServerUrl } from "../shared/serverUrl";
import { AtlasError, type AuthSession } from "../shared/types";

export type ConnectionFailureReason = "invalid" | "permission" | "unreachable";

export interface ConnectionTestResult {
  ok: boolean;
  reason?: ConnectionFailureReason;
  message: string;
}

export function formatExpiresAt(value: string | null | undefined): string {
  if (!value) return "未知";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "未知";
  return date.toLocaleString("zh-CN", { hour12: false });
}

export function useExtensionConfig() {
  const serverUrl = ref<string | null>(null);
  const session = ref<AuthSession | null>(null);
  const tokenMode = ref(false);
  const loading = ref(true);

  const serverHost = computed(() => {
    if (!serverUrl.value) return "";
    try {
      return new URL(serverUrl.value).host;
    } catch {
      return serverUrl.value;
    }
  });

  const isConfigured = computed(() => Boolean(serverUrl.value));
  const isLoggedIn = computed(() => Boolean(session.value) || tokenMode.value);
  const accessTokenExpiresAt = computed(() =>
    tokenMode.value ? "长期有效" : formatExpiresAt(session.value?.accessTokenExpiresAt),
  );

  async function reload(): Promise<void> {
    loading.value = true;
    try {
      const [storedUrl, storedSession, storedToken] = await Promise.all([
        getStoredServerUrl(),
        authSession.loadSession(),
        getExtensionToken(),
      ]);
      serverUrl.value = storedUrl;
      session.value = storedSession;
      tokenMode.value = Boolean(storedToken);
    } finally {
      loading.value = false;
    }
  }

  async function saveServer(input: string): Promise<string> {
    const previous = serverUrl.value;
    const origin = await saveServerUrl(input);
    serverUrl.value = origin;

    // 仅地址变化时清空登录态，重复保存同一地址不应把用户踢下线
    if (previous !== origin) {
      session.value = null;
      tokenMode.value = false;
    }

    return origin;
  }

  async function login(username: string, password: string): Promise<AuthSession> {
    const result = await authSession.login(username, password);
    session.value = result;
    tokenMode.value = false;
    return result;
  }

  async function loginWithToken(token: string): Promise<string> {
    const username = await authSession.loginWithToken(token);
    session.value = null;
    tokenMode.value = true;
    return username;
  }

  async function logout(): Promise<void> {
    await authSession.logout();
    session.value = null;
    tokenMode.value = false;
  }

  async function clearSessionState(): Promise<void> {
    await clearSession();
    session.value = null;
    tokenMode.value = false;
  }

  async function reauthorize(): Promise<boolean> {
    if (!serverUrl.value) return false;
    return requestHostPermission(serverUrl.value);
  }

  async function testConnection(input: string): Promise<ConnectionTestResult> {
    let origin: string;
    try {
      origin = normalizeServerUrl(input);
    } catch (error) {
      return { ok: false, reason: "invalid", message: describeAtlasError(error).message };
    }

    if (!(await hasHostPermission(origin))) {
      return {
        ok: false,
        reason: "permission",
        message: "尚未获得访问该地址的权限，请先点击「保存并授权」",
      };
    }

    try {
      const client = createAtlasClient({
        baseUrl: origin,
        hasPermission: () => hasHostPermission(origin),
      });
      await client.get("/api/health", { auth: false });
      return { ok: true, message: "连接成功，服务器可访问" };
    } catch (error) {
      const description = describeAtlasError(error);
      return {
        ok: false,
        reason:
          error instanceof AtlasError && error.code === "permission"
            ? "permission"
            : "unreachable",
        message: description.message,
      };
    }
  }

  return {
    serverUrl,
    session,
    tokenMode,
    loading,
    serverHost,
    isConfigured,
    isLoggedIn,
    accessTokenExpiresAt,
    reload,
    saveServer,
    login,
    loginWithToken,
    logout,
    clearSessionState,
    reauthorize,
    testConnection,
  };
}
