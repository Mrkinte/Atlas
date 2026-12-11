import { ref } from "vue";
import type { FnTargetType, ProtocolMode } from "@/cards/ServiceCard/config.ts";
import { APP_BASE } from "@/utils/basePath.ts";

export function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** 反代子路径前缀，根路径返回空串 */
function getBasePath(): string {
  const path = window.location.pathname.replace(/\/+$/, "");
  return path === "" || path === "/" ? "" : path;
}

/** 反代子路径下优先拼路径，端口访问时优先拼端口 */
export function resolveAutoServiceUrl(
  port?: number | null,
  proxyPath?: string,
  protocolMode?: ProtocolMode,
): string {
  const { hostname } = window.location;
  const protocol = resolveProtocol(protocolMode);
  const portUrl = port ? `${protocol}//${hostname}:${port}` : "";
  const pathUrl = proxyPath ? `${protocol}//${hostname}${proxyPath}` : "";

  return getBasePath() ? pathUrl || portUrl : portUrl || pathUrl;
}

/** 未设置时沿用当前页面协议 */
function resolveProtocol(mode?: ProtocolMode): string {
  if (mode === "https") return "https:";
  if (mode === "http") return "http:";
  return window.location.protocol;
}

/** 飞牛官方远程访问域名 */
const FN_REMOTE_SUFFIXES = [".fnos.net", ".5ddd.com"];

/** 网关下发的规范域名，优先于当前页面的 host */
const remoteHostOverride = ref("");

/** 独立部署、端口直连或后端未下发时写入空串 */
export function setFnRemoteHostOverride(host?: string | null): void {
  remoteHostOverride.value = host?.trim() ?? "";
}

/** 当前是否通过飞牛远程访问打开 Atlas */
export function isFnRemoteAccess(hostname = window.location.hostname): boolean {
  return FN_REMOTE_SUFFIXES.some((suffix) => hostname.endsWith(suffix));
}

/** 飞牛 app 的本机代理域：每应用独占域名和端口，只放行自己的令牌 */
export function isFnAppRelayHost(hostname = window.location.hostname): boolean {
  return /\.app\.5ddd\.com$/i.test(hostname);
}

/**
 * 远程访问的基础主机。Atlas 可能挂在 marjin.fnos.net/app/atlas-fnos，
 * 也可能直接以 atlas-fnos.marjin.fnos.net 打开；后者要先去掉当前应用名
 */
export function resolveFnRemoteHost(
  hostname = window.location.hostname,
  appBase = APP_BASE,
): string {
  // 以网关下发的域名为准
  if (remoteHostOverride.value) return remoteHostOverride.value;

  if (!isFnRemoteAccess(hostname)) return "";

  // APP_BASE 形如 /app/atlas-fnos，第二段是当前应用名
  const appName = appBase.split("/").filter(Boolean)[1];
  if (appName && hostname.startsWith(`${appName}.`)) {
    return hostname.slice(appName.length + 1);
  }

  return hostname;
}

/** 绑定项在远程访问下的完整地址；非远程或未绑定时返回空串 */
export function resolveFnRemoteUrl(
  fnPrefix?: string,
  fnType?: FnTargetType,
  fnGatewayPrefix?: string,
  includeInAppRelay = false,
): string {
  const host = resolveFnRemoteHost();
  if (!fnPrefix || !fnType || !host) return "";

  // 飞牛 app 内跳转缺登录态，仅在调用方确认后返回
  if (!includeInAppRelay && isFnAppRelayHost()) return "";

  if (fnType === "fn-app" && fnGatewayPrefix) {
    // 注册了统一网关：复用系统域名 + 应用声明的 /app/{appname} 路径
    return `https://${host}${fnGatewayPrefix}`;
  }

  // 端口服务应用与 Docker：使用独立应用子域
  return `https://${fnPrefix}.${host}`;
}
