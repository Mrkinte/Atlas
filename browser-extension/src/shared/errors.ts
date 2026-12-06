import { AtlasError } from "./types";

export interface ErrorDescription {
  message: string;
  needsLogin: boolean;
  readonly: boolean;
}

const NETWORK_MESSAGE =
  "无法连接服务器，请检查地址与网络；若服务器使用自签名 HTTPS 证书，请先在浏览器中打开该地址并信任证书";

export function describeAtlasError(error: unknown): ErrorDescription {
  if (error instanceof AtlasError) {
    switch (error.code) {
      case "unauthorized":
        return { message: "登录已过期，请重新登录", needsLogin: true, readonly: false };
      case "forbidden":
        return {
          message: error.isReadonly
            ? "演示环境为只读模式，无法保存到 Atlas"
            : "当前账号没有保存卡片的权限",
          needsLogin: false,
          readonly: error.isReadonly,
        };
      case "notFound":
        return {
          message: "目标分组可能已被删除，请重新选择分组",
          needsLogin: false,
          readonly: false,
        };
      case "rateLimited":
        return {
          message: error.retryAfter
            ? `请求过于频繁，请 ${error.retryAfter} 秒后重试`
            : "请求过于频繁，请稍后重试",
          needsLogin: false,
          readonly: false,
        };
      case "badRequest":
        return { message: "请求内容不正确，请检查后重试", needsLogin: false, readonly: false };
      case "network":
        return { message: NETWORK_MESSAGE, needsLogin: false, readonly: false };
      case "permission":
        return {
          message:
            "尚未获得访问服务器的权限，请在扩展详情页允许访问该站点，或重新保存服务器地址",
          needsLogin: false,
          readonly: false,
        };
      case "invalidServerUrl":
        return {
          message: error.message || "服务器地址不正确，请重新填写",
          needsLogin: false,
          readonly: false,
        };
      case "server":
        return { message: "服务器出错，请稍后重试", needsLogin: false, readonly: false };
      default:
        return {
          message: error.message || "操作失败，请稍后重试",
          needsLogin: false,
          readonly: false,
        };
    }
  }

  if (error instanceof Error && error.message) {
    return { message: error.message, needsLogin: false, readonly: false };
  }

  return { message: "操作失败，请稍后重试", needsLogin: false, readonly: false };
}
