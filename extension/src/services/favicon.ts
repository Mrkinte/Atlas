import type { FaviconUploadResult } from "../shared/types";
import { createSessionClient } from "./authSession";

// 服务器要抓取远端页面与图标，慢站会把整批导入拖住；失败留空即可
const FAVICON_TIMEOUT_MS = 8_000;

export async function uploadFavicon(url: string): Promise<string | null> {
  try {
    const client = await createSessionClient();
    const result = await client.post<FaviconUploadResult>(
      "/api/images/favicon",
      { url },
      { timeoutMs: FAVICON_TIMEOUT_MS },
    );
    return result?.url || null;
  } catch {
    return null;
  }
}
