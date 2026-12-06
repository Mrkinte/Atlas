import { AtlasError } from "./types";

export function normalizeServerUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new AtlasError("invalidServerUrl", "服务器地址不能为空");
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new AtlasError("invalidServerUrl", "服务器地址格式不正确");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new AtlasError("invalidServerUrl", "服务器地址必须以 http:// 或 https:// 开头");
  }
  if (url.username || url.password) {
    throw new AtlasError("invalidServerUrl", "服务器地址不能包含用户名或密码");
  }
  if (url.pathname !== "/" || url.search || url.hash) {
    throw new AtlasError("invalidServerUrl", "服务器地址不能包含路径、查询参数或片段");
  }

  return url.origin;
}
