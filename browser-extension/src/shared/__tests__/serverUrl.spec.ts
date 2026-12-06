import { describe, expect, it } from "vitest";
import { AtlasError } from "../types";
import { normalizeServerUrl } from "../serverUrl";

function expectInvalid(input: string) {
  try {
    normalizeServerUrl(input);
    throw new Error("应当抛出错误");
  } catch (error) {
    expect(error).toBeInstanceOf(AtlasError);
    expect((error as AtlasError).code).toBe("invalidServerUrl");
  }
}

describe("normalizeServerUrl", () => {
  it("接受带端口的 http 地址", () => {
    expect(normalizeServerUrl("http://x:5000")).toBe("http://x:5000");
  });

  it("接受带末尾斜杠的 https 地址并返回 origin", () => {
    expect(normalizeServerUrl("https://x/")).toBe("https://x");
  });

  it("去掉默认端口并小写主机", () => {
    expect(normalizeServerUrl("https://Example.COM:443/")).toBe("https://example.com");
  });

  it("拒绝非 http/https 协议", () => {
    expectInvalid("ftp://x");
    expectInvalid("x");
  });

  it("拒绝带路径、查询或片段的地址", () => {
    expectInvalid("https://x/path");
    expectInvalid("https://x/?a=1");
    expectInvalid("https://x/#hash");
  });

  it("拒绝带用户名或密码的地址", () => {
    expectInvalid("https://user:pass@x");
  });

  it("拒绝空字符串", () => {
    expectInvalid("   ");
  });
});
