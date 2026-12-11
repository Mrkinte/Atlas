import { afterEach, describe, expect, it, vi } from "vitest";
import { probeService, resolveProbeTarget } from "@/cards/ServiceCard/probe.ts";

describe("probeService", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("飞牛远程域直接走主机探测，绕过浏览器的不透明响应", async () => {
    vi.stubGlobal("window", { location: { protocol: "https:" } });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ reachable: true, latencyMs: 30 }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await probeService("https://u-fanctl.mrkinte.fnos.net/");

    expect(result).toEqual({ state: "online", latencyMs: 30, via: "server" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("网关要求登录时单独标记", async () => {
    vi.stubGlobal("window", { location: { protocol: "https:" } });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ reachable: false, reason: "auth" }), { status: 200 }),
      ),
    );

    const result = await probeService("https://mrkinte.fnos.net/app/u-fanctl");

    expect(result).toEqual({ state: "offline", reason: "auth", via: "server" });
  });

  it("飞牛 app 代理域内不参与探测", () => {
    vi.stubGlobal("window", {
      location: { hostname: "office.app.5ddd.com", protocol: "https:" },
    });

    expect(resolveProbeTarget({ hostMode: "auto", port: 8080 })).toBeNull();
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
