import { describe, expect, it } from "vitest";
import { needsAccessTokenRefresh } from "../session";

const now = Date.parse("2026-01-01T00:00:00.000Z");

function at(offsetMs: number): string {
  return new Date(now + offsetMs).toISOString();
}

describe("needsAccessTokenRefresh", () => {
  it("剩余不足 60 秒时刷新", () => {
    expect(needsAccessTokenRefresh(at(30_000), now)).toBe(true);
  });

  it("恰好 60 秒时刷新", () => {
    expect(needsAccessTokenRefresh(at(60_000), now)).toBe(true);
  });

  it("剩余超过 60 秒时不刷新", () => {
    expect(needsAccessTokenRefresh(at(61_000), now)).toBe(false);
    expect(needsAccessTokenRefresh(at(5 * 60_000), now)).toBe(false);
  });

  it("过期或无效时间视为需要刷新", () => {
    expect(needsAccessTokenRefresh(at(-1_000), now)).toBe(true);
    expect(needsAccessTokenRefresh("invalid", now)).toBe(true);
    expect(needsAccessTokenRefresh(null, now)).toBe(true);
    expect(needsAccessTokenRefresh("", now)).toBe(true);
  });
});
