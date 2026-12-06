import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AtlasError } from "../../shared/types";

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

import { refreshStoredSession } from "../sessionRefresh";

const SESSION = {
  username: "atlas",
  accessToken: "old-access",
  accessTokenExpiresAt: "2026-01-01T00:00:00.000Z",
  refreshToken: "old-refresh",
  refreshTokenExpiresAt: "2026-01-31T00:00:00.000Z",
};

function seedSession(): void {
  store.values.clear();
  store.values.set("serverUrl", "https://atlas.local");
  for (const [key, value] of Object.entries(SESSION)) store.values.set(key, value);
}

function hasStoredSession(): boolean {
  return store.values.has("refreshToken") && store.values.has("accessToken");
}

function stubFetch(status: number, body: unknown = {}): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
}

beforeEach(seedSession);
afterEach(() => vi.unstubAllGlobals());

describe("refreshStoredSession", () => {
  it("刷新成功时写回新会话", async () => {
    const next = { ...SESSION, accessToken: "new-access", refreshToken: "new-refresh" };
    stubFetch(200, next);

    await expect(refreshStoredSession()).resolves.toEqual(next);
    expect(store.values.get("accessToken")).toBe("new-access");
    expect(store.values.get("refreshToken")).toBe("new-refresh");
  });

  it("401 表示刷新令牌确实失效，清理会话", async () => {
    stubFetch(401, {});

    await expect(refreshStoredSession()).rejects.toMatchObject({ code: "unauthorized" });
    expect(hasStoredSession()).toBe(false);
  });

  it("429 限流保留会话，交由用户稍后重试", async () => {
    stubFetch(429, {});

    await expect(refreshStoredSession()).rejects.toBeInstanceOf(AtlasError);
    expect(hasStoredSession()).toBe(true);
  });

  it("5xx 保留会话", async () => {
    stubFetch(500, {});

    await expect(refreshStoredSession()).rejects.toMatchObject({ code: "server" });
    expect(hasStoredSession()).toBe(true);
  });

  it("网络错误保留会话", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("network down");
      }),
    );

    await expect(refreshStoredSession()).rejects.toMatchObject({ code: "network" });
    expect(hasStoredSession()).toBe(true);
  });

  it("200 但缺少令牌时不清会话", async () => {
    stubFetch(200, { username: "atlas" });

    await expect(refreshStoredSession()).rejects.toMatchObject({ code: "server" });
    expect(hasStoredSession()).toBe(true);
  });
});
