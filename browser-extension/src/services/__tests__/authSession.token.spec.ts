import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({ values: new Map<string, unknown>() }));

vi.mock("webextension-polyfill", () => ({
  default: {
    storage: {
      local: {
        get: async (keys: string | string[]) => {
          const list = Array.isArray(keys) ? keys : [keys];
          const result: Record<string, unknown> = {};
          for (const key of list) {
            if (store.values.has(key)) result[key] = store.values.get(key);
          }
          return result;
        },
        set: async (values: Record<string, unknown>) => {
          for (const [key, value] of Object.entries(values)) store.values.set(key, value);
        },
        remove: async (keys: string | string[]) => {
          const list = Array.isArray(keys) ? keys : [keys];
          for (const key of list) store.values.delete(key);
        },
      },
    },
    permissions: { contains: async () => true },
  },
}));

import {
  createSessionClient,
  ensureAccessToken,
  loginWithToken,
  logout,
} from "../authSession";

const SERVER = "https://atlas.local";

function seedToken(token: string): void {
  store.values.clear();
  store.values.set("serverUrl", SERVER);
  store.values.set("extensionToken", token);
}

function stubFetch(status: number, body: unknown = {}): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify(body), {
          status,
          headers: { "Content-Type": "application/json" },
        }),
    ),
  );
}

beforeEach(() => store.values.clear());
afterEach(() => vi.unstubAllGlobals());

describe("扩展令牌模式", () => {
  it("ensureAccessToken 直接返回已保存的令牌", async () => {
    seedToken("token-value");

    await expect(ensureAccessToken()).resolves.toBe("token-value");
  });

  it("loginWithToken 校验通过后只保留令牌，清掉旧会话", async () => {
    store.values.clear();
    store.values.set("serverUrl", SERVER);
    store.values.set("refreshToken", "old-refresh");
    stubFetch(200, { isAuthenticated: true, username: "atlas" });

    await expect(loginWithToken("  abc.def.ghi  ")).resolves.toBe("atlas");
    expect(store.values.get("extensionToken")).toBe("abc.def.ghi");
    expect(store.values.has("refreshToken")).toBe(false);
  });

  it("令牌无效时报错且不落库", async () => {
    store.values.set("serverUrl", SERVER);
    stubFetch(200, { isAuthenticated: false });

    await expect(loginWithToken("bad-token")).rejects.toMatchObject({ code: "unauthorized" });
    expect(store.values.has("extensionToken")).toBe(false);
  });

  it("登出只清除本地令牌，不发请求", async () => {
    seedToken("token-value");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await logout();

    expect(store.values.has("extensionToken")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("请求携带令牌，401 时不再尝试刷新", async () => {
    seedToken("token-value");
    const fetchMock = vi.fn(
      async () =>
        new Response("{}", { status: 401, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = await createSessionClient();
    await expect(client.get("/api/cards")).rejects.toMatchObject({ code: "unauthorized" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toMatchObject({ Authorization: "Bearer token-value" });
  });
});
