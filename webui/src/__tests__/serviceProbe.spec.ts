import { afterEach, describe, expect, it, vi } from "vitest";
import { probeService } from "@/cards/ServiceCard/probe.ts";

describe("probeService", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("HTTPS 页面探测 HTTP 目标时交给后端兜底", async () => {
    vi.stubGlobal("window", { location: { protocol: "https:" } });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ reachable: true, latencyMs: 12 }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await probeService("http://192.168.1.18:3000");

    expect(result).toEqual({ state: "online", latencyMs: 12, via: "server" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("后端兜底不可用时保留混合内容限制", async () => {
    vi.stubGlobal("window", { location: { protocol: "https:" } });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 500 })));

    const result = await probeService("http://192.168.1.18:3000");

    expect(result).toEqual({ state: "offline", reason: "mixed-content" });
  });
});
