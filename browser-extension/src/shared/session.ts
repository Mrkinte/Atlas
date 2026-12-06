export const ACCESS_TOKEN_REFRESH_SKEW_MS = 60_000;

export function parseTimestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

export function needsAccessTokenRefresh(
  expiresAt: string | null | undefined,
  now: number = Date.now(),
): boolean {
  const expires = parseTimestamp(expiresAt);
  return expires === null || expires - now <= ACCESS_TOKEN_REFRESH_SKEW_MS;
}
