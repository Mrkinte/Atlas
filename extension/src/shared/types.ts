export type AtlasErrorCode =
  | "unauthorized"
  | "forbidden"
  | "notFound"
  | "rateLimited"
  | "badRequest"
  | "network"
  | "permission"
  | "invalidServerUrl"
  | "server"
  | "unknown";

export interface AtlasErrorOptions {
  status?: number;
  /** 秒 */
  retryAfter?: number;
  serverCode?: string;
  isReadonly?: boolean;
}

export class AtlasError extends Error {
  readonly code: AtlasErrorCode;
  readonly status?: number;
  readonly retryAfter?: number;
  readonly serverCode?: string;
  readonly isReadonly: boolean;

  constructor(code: AtlasErrorCode, message: string, options: AtlasErrorOptions = {}) {
    super(message);
    this.name = "AtlasError";
    this.code = code;
    this.status = options.status;
    this.retryAfter = options.retryAfter;
    this.serverCode = options.serverCode;
    this.isReadonly = options.isReadonly ?? false;
  }
}

export interface AuthSession {
  username: string;
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

/** 页面与后台之间串行刷新登录态的固定消息类型 */
export const AUTH_REFRESH_MESSAGE = "atlas:auth-refresh";

export interface SerializedAtlasError {
  code: AtlasErrorCode;
  message: string;
  status?: number;
  retryAfter?: number;
  serverCode?: string;
  isReadonly?: boolean;
}

export type AuthRefreshResponse =
  | { ok: true; session: AuthSession }
  | { ok: false; error: SerializedAtlasError };

export interface AtlasSettings {
  siteTitle: string;
  desktopCols: number;
  primaryColor?: string;
  [key: string]: unknown;
}

export interface CardGroup {
  uuid: string;
  name: string;
  sortOrder: number;
  collapsed: boolean;
}

export interface ServiceCardData {
  name: string;
  description: string;
  hostMode: "auto" | "manual";
  protocol: "auto" | "http" | "https";
  port: number | null;
  path: string;
  url1: string;
  url2: string;
  url3: string;
  icon: string;
  openMethod: string;
}

export interface Card {
  uuid: string;
  smX: number;
  smY: number;
  smWidth: number;
  smHeight: number;
  lgX: number;
  lgY: number;
  lgWidth: number;
  lgHeight: number;
  minWidth: number;
  minHeight: number;
  /** 匿名可见；false 表示仅登录可见 */
  isVisible: boolean;
  mobileVisible: boolean;
  type: string;
  groupUuid: string;
  data: Record<string, unknown> | null;
}

export interface CreateCardRequest {
  uuid: string;
  smX: number;
  smY: number;
  smWidth: number;
  smHeight: number;
  lgX: number;
  lgY: number;
  lgWidth: number;
  lgHeight: number;
  minWidth: number;
  minHeight: number;
  isVisible: boolean;
  mobileVisible: boolean;
  type: string;
  data: ServiceCardData;
  groupUuid: string;
}

export interface FaviconUploadResult {
  id: string;
  originalName: string;
  kind: string;
  url: string;
}
