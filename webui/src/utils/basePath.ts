/** 网关部署时由后端注入 /app/{appname}/ 前缀，独立部署为 / */
function readBase(): string {
  if (typeof window === "undefined") return "/";
  return (window as Window & { __ATLAS_BASE__?: string }).__ATLAS_BASE__ || "/";
}

export const APP_BASE = readBase();

/** 把站内绝对路径拼到部署前缀上；外部地址原样返回 */
export function withBase(path: string): string {
  if (!APP_BASE.startsWith("/") || !path.startsWith("/")) return path;
  return `${APP_BASE.replace(/\/$/, "")}${path}`;
}

/** vue-router 使用的 base，去掉末尾斜杠 */
export const ROUTER_BASE = APP_BASE === "/" ? "/" : APP_BASE.replace(/\/$/, "");

/** 接口客户端使用的前缀；根路径留空以保持相对请求 */
export const API_BASE = APP_BASE === "/" ? "" : APP_BASE.replace(/\/$/, "");
