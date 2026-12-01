import { normalizeServerUrl } from "../shared/serverUrl";
import { AtlasError } from "../shared/types";
import { hasHostPermission, requestHostPermission } from "./permissions";
import * as storage from "./storage";

export async function getStoredServerUrl(): Promise<string | null> {
  return storage.getServerUrl();
}

export async function saveServerUrl(input: string): Promise<string> {
  const origin = normalizeServerUrl(input);
  const previous = await storage.getServerUrl();

  const granted = (await hasHostPermission(origin)) || (await requestHostPermission(origin));
  if (!granted) {
    throw new AtlasError("permission", "未获得访问该地址的权限");
  }

  // 重复保存同一地址不应把用户踢下线
  if (previous !== origin) {
    await storage.clearSession();
    await storage.setLastGroupUuid(null);
  }

  await storage.setServerUrl(origin);

  return origin;
}
