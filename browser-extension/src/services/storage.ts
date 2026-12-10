import browser from "webextension-polyfill";
import { DEFAULT_CARD_WIDTH, clampCardWidth } from "../shared/layout";
import type { AuthSession } from "../shared/types";

export const STORAGE_KEYS = {
  serverUrl: "serverUrl",
  username: "username",
  accessToken: "accessToken",
  accessTokenExpiresAt: "accessTokenExpiresAt",
  refreshToken: "refreshToken",
  refreshTokenExpiresAt: "refreshTokenExpiresAt",
  extensionToken: "extensionToken",
  lastGroupUuid: "lastGroupUuid",
  onlyVisible: "onlyVisible",
  cardWidth: "cardWidth",
} as const;

const SESSION_KEYS: string[] = [
  STORAGE_KEYS.username,
  STORAGE_KEYS.accessToken,
  STORAGE_KEYS.accessTokenExpiresAt,
  STORAGE_KEYS.refreshToken,
  STORAGE_KEYS.refreshTokenExpiresAt,
  STORAGE_KEYS.extensionToken,
];

async function read<T>(key: string): Promise<T | null> {
  const values = await browser.storage.local.get(key);
  const value = values[key];
  return value === undefined || value === null ? null : (value as T);
}

async function write(key: string, value: unknown): Promise<void> {
  if (value === null || value === undefined) {
    await browser.storage.local.remove(key);
    return;
  }
  await browser.storage.local.set({ [key]: value });
}

export function getServerUrl(): Promise<string | null> {
  return read<string>(STORAGE_KEYS.serverUrl);
}

export function setServerUrl(value: string | null): Promise<void> {
  return write(STORAGE_KEYS.serverUrl, value);
}

export function getLastGroupUuid(): Promise<string | null> {
  return read<string>(STORAGE_KEYS.lastGroupUuid);
}

export function setLastGroupUuid(value: string | null): Promise<void> {
  return write(STORAGE_KEYS.lastGroupUuid, value);
}

export async function getOnlyVisible(): Promise<boolean> {
  return (await read<boolean>(STORAGE_KEYS.onlyVisible)) ?? false;
}

export function setOnlyVisible(value: boolean): Promise<void> {
  return write(STORAGE_KEYS.onlyVisible, value);
}

export async function getCardWidth(): Promise<number> {
  const stored = await read<number>(STORAGE_KEYS.cardWidth);
  return stored === null ? DEFAULT_CARD_WIDTH : clampCardWidth(stored);
}

export function setCardWidth(value: number): Promise<void> {
  return write(STORAGE_KEYS.cardWidth, clampCardWidth(value));
}

export async function getSession(): Promise<AuthSession | null> {
  const values = await browser.storage.local.get(SESSION_KEYS);

  const username = values[STORAGE_KEYS.username];
  const accessToken = values[STORAGE_KEYS.accessToken];
  const accessTokenExpiresAt = values[STORAGE_KEYS.accessTokenExpiresAt];
  const refreshToken = values[STORAGE_KEYS.refreshToken];
  const refreshTokenExpiresAt = values[STORAGE_KEYS.refreshTokenExpiresAt];

  if (
    typeof username !== "string" ||
    typeof accessToken !== "string" ||
    typeof accessTokenExpiresAt !== "string" ||
    typeof refreshToken !== "string" ||
    typeof refreshTokenExpiresAt !== "string"
  ) {
    return null;
  }

  return {
    username,
    accessToken,
    accessTokenExpiresAt,
    refreshToken,
    refreshTokenExpiresAt,
  };
}

export async function setSession(session: AuthSession): Promise<void> {
  await browser.storage.local.set({
    [STORAGE_KEYS.username]: session.username,
    [STORAGE_KEYS.accessToken]: session.accessToken,
    [STORAGE_KEYS.accessTokenExpiresAt]: session.accessTokenExpiresAt,
    [STORAGE_KEYS.refreshToken]: session.refreshToken,
    [STORAGE_KEYS.refreshTokenExpiresAt]: session.refreshTokenExpiresAt,
  });
}

export async function clearSession(): Promise<void> {
  await browser.storage.local.remove(SESSION_KEYS);
}

/** 飞牛网关部署下由 Atlas 签发的长期令牌，只具备卡片写入权限 */
export function getExtensionToken(): Promise<string | null> {
  return read<string>(STORAGE_KEYS.extensionToken);
}

export function setExtensionToken(value: string | null): Promise<void> {
  return write(STORAGE_KEYS.extensionToken, value);
}
