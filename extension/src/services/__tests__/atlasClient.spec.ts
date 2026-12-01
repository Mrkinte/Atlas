import { describe, expect, it } from "vitest";
import {
  createAtlasClient,
  joinUrl,
  mapErrorResponse,
  parseRetryAfter,
} from "../atlasClient";
import { AtlasError } from "../../shared/types";

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init,
  });
}

describe("joinUrl", () => {
  it("拼接时去掉 baseUrl 末尾斜杠", () => {
    expect(joinUrl("https://atlas.local/", "/api/health")).toBe(
      "https://atlas.local/api/health",
    );
    expect(joinUrl("https://atlas.local", "api/health")).toBe(
      "https://atlas.local/api/health",
    );
  });
});

describe("mapErrorResponse", () => {
  it("401 映射为 unauthorized", () => {
    const error = mapErrorResponse(401, {});
    expect(error).toBeInstanceOf(AtlasError);
    expect(error.code).toBe("unauthorized");
    expect(error.status).toBe(401);
  });

  it("403 demo-readonly 标记为只读", () => {
    const error = mapErrorResponse(403, { code: "demo-readonly" });
    expect(error.code).toBe("forbidden");
    expect(error.isReadonly).toBe(true);
    expect(error.serverCode).toBe("demo-readonly");
  });

  it("普通 403 不是只读", () => {
    const error = mapErrorResponse(403, {});
    expect(error.code).toBe("forbidden");
    expect(error.isReadonly).toBe(false);
  });

  it("404 映射为 notFound", () => {
    expect(mapErrorResponse(404, null).code).toBe("notFound");
  });

  it("400 映射为 badRequest", () => {
    expect(mapErrorResponse(400, null).code).toBe("badRequest");
  });

  it("429 带 retryAfter", () => {
    const error = mapErrorResponse(429, null, 30);
    expect(error.code).toBe("rateLimited");
    expect(error.retryAfter).toBe(30);
    expect(error.message).toContain("30");
  });

  it("错误消息不包含令牌", () => {
    const error = mapErrorResponse(401, { accessToken: "secret-token" });
    expect(error.message).not.toContain("secret-token");
  });
});

describe("parseRetryAfter", () => {
  it("解析秒数", () => {
    expect(parseRetryAfter("15")).toBe(15);
  });

  it("解析 HTTP 日期", () => {
    expect(parseRetryAfter(new Date(Date.now() + 20_000).toUTCString())).toBeGreaterThanOrEqual(19);
  });

  it("无效值返回 undefined", () => {
    expect(parseRetryAfter(null)).toBeUndefined();
    expect(parseRetryAfter("later")).toBeUndefined();
  });
});

describe("createAtlasClient", () => {
  it("401 时刷新一次并重试", async () => {
    const calls: string[] = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push(`${String(input)} ${init?.method ?? "GET"}`);
      if (calls.length === 1) return jsonResponse({}, { status: 401 });
      return jsonResponse({ ok: true });
    }) as typeof fetch;

    let refreshCount = 0;
    const client = createAtlasClient({
      baseUrl: "https://atlas.local",
      getAccessToken: async () => "old-token",
      refreshAccessToken: async () => {
        refreshCount += 1;
        return "new-token";
      },
      fetchImpl,
    });

    await expect(client.get("/api/cards")).resolves.toEqual({ ok: true });
    expect(calls).toHaveLength(2);
    expect(refreshCount).toBe(1);
  });

  it("重试后仍 401 时抛出 unauthorized", async () => {
    const fetchImpl = (async () => jsonResponse({}, { status: 401 })) as typeof fetch;
    const client = createAtlasClient({
      baseUrl: "https://atlas.local",
      getAccessToken: async () => "token",
      refreshAccessToken: async () => "token-2",
      fetchImpl,
    });

    await expect(client.get("/api/cards")).rejects.toMatchObject({ code: "unauthorized" });
  });

  it("429 读取 Retry-After", async () => {
    const fetchImpl = (async () =>
      jsonResponse({}, { status: 429, headers: { "Retry-After": "12" } })) as typeof fetch;
    const client = createAtlasClient({
      baseUrl: "https://atlas.local",
      getAccessToken: async () => "token",
      fetchImpl,
    });

    await expect(client.get("/api/settings")).rejects.toMatchObject({
      code: "rateLimited",
      retryAfter: 12,
    });
  });

  it("缺少登录信息时直接抛出 unauthorized", async () => {
    const client = createAtlasClient({
      baseUrl: "https://atlas.local",
      fetchImpl: (async () => jsonResponse({})) as typeof fetch,
    });

    await expect(client.get("/api/cards")).rejects.toMatchObject({ code: "unauthorized" });
  });

  it("fetch TypeError 且无权限时映射为 permission", async () => {
    const fetchImpl = (async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch;

    const client = createAtlasClient({
      baseUrl: "https://atlas.local",
      getAccessToken: async () => "token",
      hasPermission: async () => false,
      fetchImpl,
    });

    await expect(client.get("/api/health")).rejects.toMatchObject({ code: "permission" });
  });

  it("fetch TypeError 且已有权限时映射为 network", async () => {
    const fetchImpl = (async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch;

    const client = createAtlasClient({
      baseUrl: "https://atlas.local",
      getAccessToken: async () => "token",
      hasPermission: async () => true,
      fetchImpl,
    });

    await expect(client.get("/api/health")).rejects.toMatchObject({ code: "network" });
  });

  it("204 返回 undefined", async () => {
    const fetchImpl = (async () => new Response(null, { status: 204 })) as typeof fetch;
    const client = createAtlasClient({
      baseUrl: "https://atlas.local",
      fetchImpl,
    });

    await expect(
      client.post("/api/auth/extension/logout", { refreshToken: "r" }, { auth: false }),
    ).resolves.toBeUndefined();
  });

  it("单次请求可覆盖客户端默认超时", async () => {
    const fetchImpl = ((_input: RequestInfo | URL, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        });
      });
    }) as typeof fetch;

    const client = createAtlasClient({
      baseUrl: "https://atlas.local",
      getAccessToken: async () => "token",
      timeoutMs: 60_000,
      fetchImpl,
    });

    await expect(
      client.post("/api/images/favicon", { url: "https://example.com/" }, { timeoutMs: 20 }),
    ).rejects.toMatchObject({ code: "network" });
  });
});
