import { computed, ref } from "vue";
import { createAtlasClient } from "../services/atlasClient";
import * as authSession from "../services/authSession";
import { hasHostPermission, requestHostPermission } from "../services/permissions";
import { getStoredServerUrl, saveServerUrl } from "../services/serverUrl";
import { clearSession } from "../services/storage";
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
  const isLoggedIn = computed(() => Boolean(session.value));
  const accessTokenExpiresAt = computed(() =>
    formatExpiresAt(session.value?.accessTokenExpiresAt),
  );

  async function reload(): Promise<void> {
    loading.value = true;
    try {
      const [storedUrl, storedSession] = await Promise.all([
        getStoredServerUrl(),
        authSession.loadSession(),
      ]);
      serverUrl.value = storedUrl;
      session.value = storedSession;
    } finally {
      loading.value = false;
    }
  }

  async function saveServer(input: string): Promise<string> {
    const origin = await saveServerUrl(input);
    serverUrl.value = origin;
    session.value = null;
    return origin;
  }

  async function login(username: string, password: string): Promise<AuthSession> {
    const result = await authSession.login(username, password);
    session.value = result;
    return result;
  }

  async function logout(): Promise<void> {
    await authSession.logout();
    session.value = null;
  }

  async function clearSessionState(): Promise<void> {
    await clearSession();
    session.value = null;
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
    loading,
    serverHost,
    isConfigured,
    isLoggedIn,
    accessTokenExpiresAt,
    reload,
    saveServer,
    login,
    logout,
    clearSessionState,
    reauthorize,
    testConnection,
  };
}
