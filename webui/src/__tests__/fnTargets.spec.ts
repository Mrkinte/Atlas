import { afterEach, describe, expect, it, vi } from "vitest";
import type { SelectOption } from "naive-ui";
import {
  buildFnTargetOptions,
  type FnosTargetsResponse,
} from "@/cards/ServiceCard/fnTargets.ts";
import {
  resolveFnRemoteHost,
  resolveFnRemoteUrl,
  setFnRemoteHostOverride,
} from "@/cards/ServiceCard/target.ts";
import { resolveProbeTarget } from "@/cards/ServiceCard/probe.ts";

const targets: FnosTargetsResponse = {
  dockerEnabled: true,
  dockerAvailable: true,
  apps: [
    {
      appName: "atlas-fnos",
      displayName: "Atlas",
      version: "1.6.1",
      hasWebEntry: true,
      unifiedGateway: true,
      gatewayPrefix: "/app/atlas-fnos",
      uiUrl: "/app/atlas-fnos",
    },
    {
      appName: "qBittorrent",
      displayName: "qBittorrent",
      version: "4.6.0",
      hasWebEntry: true,
      unifiedGateway: false,
      gatewayPrefix: null,
      uiUrl: "/",
    },
  ],
  containers: [
    {
      id: "abc123def4567890abc123def4567890",
      shortId: "abc123def456",
      name: "gitea",
      image: "gitea/gitea:latest",
      state: "running",
      ports: [
        {
          index: 0,
          privatePort: 3000,
          publicPort: 3001,
          ip: "0.0.0.0",
        },
      ],
    },
    {
      id: "ffffffffffff",
      shortId: "ffffffffffff",
      name: "no-port",
      image: "busybox",
      state: "exited",
      ports: [],
    },
  ],
};

function groupChildren(options: SelectOption[], key: string): SelectOption[] {
  for (const option of options) {
    if (option.type === "group" && option.key === key) {
      return (option.children ?? []) as SelectOption[];
    }
  }
  return [];
}

describe("飞牛远程绑定选项", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("应用标注网关或子域，Docker 显示容器名和公网端口", () => {
    const { options, index } = buildFnTargetOptions(targets);
    const apps = groupChildren(options, "apps");
    const docker = groupChildren(options, "docker");

    expect(apps.map((option) => option.label)).toEqual([
      "atlas-fnos（网关）",
      "qBittorrent（子域）",
    ]);
    expect(docker.map((option) => option.label)).toEqual(["gitea:3001"]);

    expect(index.get("fn-app:atlas-fnos")).toEqual({
      fnType: "fn-app",
      fnPrefix: "atlas-fnos",
      fnGatewayPrefix: "/app/atlas-fnos",
    });
    expect(index.get("fn-app:qBittorrent")).toEqual({
      fnType: "fn-app",
      fnPrefix: "qBittorrent",
      fnGatewayPrefix: undefined,
    });
    expect(index.get("fn-docker:abc123def456-0")).toEqual({
      fnType: "fn-docker",
      fnPrefix: "abc123def456-0",
    });
  });

  it("首项为取消绑定", () => {
    const { options } = buildFnTargetOptions(targets);

    expect(options[0]).toEqual({ label: "不使用", value: "" });
  });

  it("没有端口的容器不出现在列表中", () => {
    const { options } = buildFnTargetOptions(targets);
    const docker = groupChildren(options, "docker");

    expect(docker.map((option) => option.value)).not.toContain("fn-docker:ffffffffffff-0");
  });

  it("已失效的绑定保留原网关前缀并可清除", () => {
    const { options, index } = buildFnTargetOptions(targets, {
      fnType: "fn-app",
      fnPrefix: "removed-app",
      fnGatewayPrefix: "/app/removed-app",
    });

    expect(options[0]).toEqual({
      label: "已失效：removed-app",
      value: "fn-app:removed-app",
    });
    expect(index.get("fn-app:removed-app")).toEqual({
      fnType: "fn-app",
      fnPrefix: "removed-app",
      fnGatewayPrefix: "/app/removed-app",
    });
  });
});

describe("飞牛远程地址拼接", () => {
  afterEach(() => {
    setFnRemoteHostOverride(null);
    vi.unstubAllGlobals();
  });

  it("路径访问与子域访问都能还原基础主机", () => {
    expect(resolveFnRemoteHost("marjin.fnos.net", "/app/atlas-fnos")).toBe(
      "marjin.fnos.net",
    );
    expect(resolveFnRemoteHost("atlas-fnos.marjin.fnos.net", "/app/atlas-fnos")).toBe(
      "marjin.fnos.net",
    );
  });

  it("统一网关应用复用系统域名和网关路径", () => {
    vi.stubGlobal("window", { location: { hostname: "marjin.fnos.net" } });

    expect(resolveFnRemoteUrl("atlas-fnos", "fn-app", "/app/atlas-fnos")).toBe(
      "https://marjin.fnos.net/app/atlas-fnos",
    );
  });

  it("普通应用与 Docker 使用独立子域", () => {
    vi.stubGlobal("window", { location: { hostname: "marjin.fnos.net" } });

    expect(resolveFnRemoteUrl("qBittorrent", "fn-app", "")).toBe(
      "https://qBittorrent.marjin.fnos.net",
    );
    expect(resolveFnRemoteUrl("abc123def456-0", "fn-docker")).toBe(
      "https://abc123def456-0.marjin.fnos.net",
    );
  });

  it("5ddd.com 域名同样按远程访问处理", () => {
    vi.stubGlobal("window", { location: { hostname: "marjin.5ddd.com" } });

    expect(resolveFnRemoteHost("atlas-fnos.marjin.5ddd.com", "/app/atlas-fnos")).toBe(
      "marjin.5ddd.com",
    );
    expect(resolveFnRemoteUrl("qBittorrent", "fn-app", "")).toBe(
      "https://qBittorrent.marjin.5ddd.com",
    );
  });

  it("局域网访问不覆盖原有地址", () => {
    vi.stubGlobal("window", { location: { hostname: "192.168.1.10" } });

    expect(resolveFnRemoteUrl("atlas-fnos", "fn-app", "/app/atlas-fnos")).toBe("");
  });

  it("网关下发本机地址时不拼远程子域", () => {
    vi.stubGlobal("window", { location: { hostname: "192.168.1.18" } });
    setFnRemoteHostOverride("192.168.1.18");

    expect(resolveFnRemoteHost()).toBe("");
    expect(resolveFnRemoteUrl("abc123def456-0", "fn-docker")).toBe("");
    expect(resolveFnRemoteUrl("atlas-fnos", "fn-app", "/app/atlas-fnos")).toBe("");
  });

  it("局域网入口忽略网关下发的远程域名", () => {
    vi.stubGlobal("window", { location: { hostname: "192.168.1.18" } });
    setFnRemoteHostOverride("marjin.fnos.net");

    expect(resolveFnRemoteHost()).toBe("");
    expect(resolveFnRemoteUrl("abc123def456-0", "fn-docker")).toBe("");
  });

  it("app 代理域用网关下发的域名拼地址", () => {
    vi.stubGlobal("window", { location: { hostname: "atlas-fnos.app.5ddd.com" } });
    setFnRemoteHostOverride("marjin.fnos.net");

    expect(resolveFnRemoteHost()).toBe("marjin.fnos.net");
    expect(resolveFnRemoteUrl("qBittorrent", "fn-app", "", true)).toBe(
      "https://qBittorrent.marjin.fnos.net",
    );
  });

  it("app 代理域缺后端域名时不拼地址", () => {
    vi.stubGlobal("window", { location: { hostname: "atlas-fnos.app.5ddd.com" } });
    setFnRemoteHostOverride(null);

    expect(resolveFnRemoteHost()).toBe("");
    expect(resolveFnRemoteUrl("qBittorrent", "fn-app", "", true)).toBe("");
  });

  it("探测目标与点击地址使用同一远程规则", () => {
    vi.stubGlobal("window", { location: { hostname: "marjin.fnos.net" } });

    expect(
      resolveProbeTarget({
        hostMode: "auto",
        port: 8080,
        fnType: "fn-app",
        fnPrefix: "atlas-fnos",
        fnGatewayPrefix: "/app/atlas-fnos",
      }),
    ).toBe("https://marjin.fnos.net/app/atlas-fnos");
  });
});
