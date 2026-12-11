import type { ServiceCardConfig } from "@/cards/ServiceCard/config.ts";
import {
  isFnAppRelayHost,
  isFnRemoteAccess,
  isValidHttpUrl,
  resolveAutoServiceUrl,
  resolveFnRemoteUrl,
} from "@/cards/ServiceCard/target.ts";
import { API_BASE } from "@/utils/basePath.ts";

export const PROBE_TIMEOUT_MS = 5000;

/** 取中位数，削弱单次网络抖动 */
const PROBE_SAMPLES = 3;

/** aborted 表示主动取消，不用于展示；mixed-content 属于浏览器安全策略限制，与网络状态无关 */
export type ProbeFailureReason =
  | "timeout"
  | "unreachable"
  | "auth"
  | "aborted"
  | "mixed-content";

/** server 表示结果来自 Atlas 所在主机的兜底探测，不代表访问者设备可直接访问 */
export type ProbeSource = "server";

export type ServiceProbeResult =
  | { state: "online"; latencyMs: number; via?: ProbeSource }
  | { state: "offline"; reason: ProbeFailureReason; via?: ProbeSource };

/** 手动模式取第一个合法网址，即卡片默认打开的目标 */
export function resolveProbeTarget(config: Partial<ServiceCardConfig>): string | null {
  // 飞牛 app 的代理域推不出其他服务地址，探测只会得到误导性的不可达
  if (isFnAppRelayHost()) return null;

  const remote = resolveFnRemoteUrl(
    config.fnPrefix,
    config.fnType,
    config.fnGatewayPrefix,
  );
  if (remote) return remote;

  if (config.hostMode === "manual") {
    const urls = [config.url1, config.url2, config.url3]
      .map((url) => url?.trim() ?? "")
      .filter((url) => isValidHttpUrl(url));
    return urls[0] ?? null;
  }

  const autoUrl = resolveAutoServiceUrl(config.port, config.path, config.protocol);
  return isValidHttpUrl(autoUrl) ? autoUrl : null;
}

/** 避免代理或浏览器缓存导致耗时失真 */
function withCacheBuster(url: string): string {
  const target = new URL(url);
  target.searchParams.set("_atlas_probe", Math.random().toString(36).slice(2));
  return target.toString();
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** HTTPS 页面请求 HTTP 地址会被浏览器按混合活动内容拦截，请求根本发不出去 */
function isMixedContentTarget(url: string): boolean {
  return (
    typeof window !== "undefined"
    && window.location.protocol === "https:"
    && new URL(url).protocol === "http:"
  );
}

/** no-cors 不要求目标配置 CORS，但响应不可读，请求完成即视为可达 */
async function probeInBrowser(url: string, signal?: AbortSignal): Promise<ServiceProbeResult> {
  if (isMixedContentTarget(url)) return { state: "offline", reason: "mixed-content" };

  const latencies: number[] = [];

  for (let index = 0; index < PROBE_SAMPLES; index += 1) {
    if (signal?.aborted) return { state: "offline", reason: "aborted" };

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    const abortFromOutside = () => controller.abort();
    signal?.addEventListener("abort", abortFromOutside, { once: true });

    const startedAt = performance.now();
    try {
      await fetch(withCacheBuster(url), {
        method: "HEAD",
        mode: "no-cors",
        cache: "no-store",
        credentials: "omit",
        redirect: "follow",
        signal: controller.signal,
      });
      latencies.push(performance.now() - startedAt);
    } catch {
      if (signal?.aborted) return { state: "offline", reason: "aborted" };
      return {
        state: "offline",
        reason: controller.signal.aborted ? "timeout" : "unreachable",
      };
    } finally {
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", abortFromOutside);
    }
  }

  return { state: "online", latencyMs: Math.round(median(latencies)) };
}

type ServerProbeResponse = {
  reachable?: boolean;
  latencyMs?: number;
  reason?: string;
};

/** 返回 null 表示兜底接口不可用，调用方保留前端探测结果 */
async function probeViaServer(
  url: string,
  signal?: AbortSignal,
): Promise<ServiceProbeResult | null> {
  try {
    const response = await fetch(`${API_BASE}/api/probe`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
      signal,
    });
    if (!response.ok) return null;

    const data = (await response.json()) as ServerProbeResponse;
    if (data.reachable) {
      return {
        state: "online",
        latencyMs: Math.max(0, Math.round(data.latencyMs ?? 0)),
        via: "server",
      };
    }

    return {
      state: "offline",
      reason:
        data.reason === "auth"
          ? "auth"
          : data.reason === "timeout"
            ? "timeout"
            : "unreachable",
      via: "server",
    };
  } catch {
    return null;
  }
}

/** 飞牛远程域在浏览器里只能拿到不透明响应，分不清网关拒绝，交给主机判断 */
function isRemoteGatewayTarget(url: string): boolean {
  try {
    return isFnRemoteAccess(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * 浏览器优先。只有浏览器本身禁止请求（混合内容）或请求直接失败时才让主机兜底，
 * 超时不兜底，避免离线卡片额外等一整轮
 */
export async function probeService(
  url: string,
  signal?: AbortSignal,
): Promise<ServiceProbeResult> {
  if (isRemoteGatewayTarget(url)) {
    return (await probeViaServer(url, signal)) ?? { state: "offline", reason: "unreachable" };
  }

  const result = await probeInBrowser(url, signal);
  if (result.state === "online") return result;
  if (result.reason !== "mixed-content" && result.reason !== "unreachable") return result;

  return (await probeViaServer(url, signal)) ?? result;
}
