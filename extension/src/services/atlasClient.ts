import { AtlasError } from "../shared/types";

export const DEFAULT_TIMEOUT_MS = 15_000;

export interface AtlasClientConfig {
  baseUrl: string;
  getAccessToken?: () => Promise<string | null>;
  refreshAccessToken?: () => Promise<string | null>;
  hasPermission?: () => Promise<boolean>;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  auth?: boolean;
  retryOnUnauthorized?: boolean;
  /** 覆盖客户端默认超时；图标这类可失败的请求用更短的超时 */
  timeoutMs?: number;
}

export interface AtlasClient {
  request<T>(path: string, options?: RequestOptions): Promise<T>;
  get<T>(path: string, options?: Omit<RequestOptions, "method" | "body">): Promise<T>;
  post<T>(path: string, body?: unknown, options?: Omit<RequestOptions, "method" | "body">): Promise<T>;
}

export function joinUrl(baseUrl: string, path: string): string {
  const base = baseUrl.replace(/\/+$/, "");
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${base}${suffix}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;

  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);

  const date = Date.parse(trimmed);
  if (Number.isNaN(date)) return undefined;
  return Math.max(0, Math.ceil((date - Date.now()) / 1000));
}

export function mapErrorResponse(
  status: number,
  body: unknown,
  retryAfter?: number,
): AtlasError {
  const serverCode = isRecord(body) && typeof body.code === "string" ? body.code : undefined;

  switch (status) {
    case 401:
      return new AtlasError("unauthorized", "登录状态已失效，请重新登录", { status });
    case 403:
      return serverCode === "demo-readonly"
        ? new AtlasError("forbidden", "演示环境为只读模式，无法保存", {
            status,
            serverCode,
            isReadonly: true,
          })
        : new AtlasError("forbidden", "没有权限执行该操作", { status, serverCode });
    case 404:
      return new AtlasError("notFound", "接口不存在，请检查服务器地址", { status });
    case 429:
      return new AtlasError(
        "rateLimited",
        retryAfter ? `请求过于频繁，请 ${retryAfter} 秒后重试` : "请求过于频繁，请稍后重试",
        { status, retryAfter },
      );
    case 400:
      return new AtlasError("badRequest", "请求参数不正确", { status });
    default:
      return status >= 500
        ? new AtlasError("server", "服务器出错，请稍后重试", { status })
        : new AtlasError("unknown", "请求失败", { status });
  }
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;

  const text = await response.text();
  if (!text) return undefined;

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export function createAtlasClient(config: AtlasClientConfig): AtlasClient {
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl = config.fetchImpl ?? globalThis.fetch.bind(globalThis);

  async function send(
    path: string,
    options: RequestOptions,
    token: string | null,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? timeoutMs);

    const headers: Record<string, string> = { Accept: "application/json" };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;

    try {
      return await fetchImpl(joinUrl(config.baseUrl, path), {
        method: options.method ?? "GET",
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal,
      });
    } catch (error) {
      if (isAbortError(error)) {
        throw new AtlasError("network", "请求超时，请检查服务器是否可达");
      }

      if (error instanceof TypeError) {
        let permitted = false;
        try {
          permitted = (await config.hasPermission?.()) ?? false;
        } catch {
          permitted = false;
        }

        throw permitted
          ? new AtlasError("network", "网络请求失败，请检查服务器是否可达")
          : new AtlasError("permission", "未授权访问该服务器，请重新保存服务器地址");
      }

      throw new AtlasError("network", "网络请求失败，请检查服务器是否可达");
    } finally {
      clearTimeout(timer);
    }
  }

  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const auth = options.auth !== false;
    const token = auth ? ((await config.getAccessToken?.()) ?? null) : null;

    if (auth && !token) {
      throw new AtlasError("unauthorized", "请先登录后再操作");
    }

    let response = await send(path, options, token);

    if (
      response.status === 401 &&
      auth &&
      options.retryOnUnauthorized !== false &&
      config.refreshAccessToken
    ) {
      const refreshed = await config.refreshAccessToken();
      response = await send(path, options, refreshed ?? token);
    }

    const body = await readBody(response);
    if (!response.ok) {
      throw mapErrorResponse(
        response.status,
        body,
        parseRetryAfter(response.headers.get("retry-after")),
      );
    }

    return body as T;
  }

  return {
    request,
    get: <T>(path: string, options: Omit<RequestOptions, "method" | "body"> = {}) =>
      request<T>(path, options),
    post: <T>(path: string, body?: unknown, options: Omit<RequestOptions, "method" | "body"> = {}) =>
      request<T>(path, { ...options, method: "POST", body }),
  };
}
