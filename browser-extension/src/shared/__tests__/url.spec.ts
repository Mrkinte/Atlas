import { describe, expect, it } from "vitest";
import { isSupportedPageUrl, normalizeUrl, parseAddPageTarget } from "../url";

describe("normalizeUrl", () => {
  it("去掉默认端口并保留路径与查询大小写", () => {
    expect(normalizeUrl("HTTP://Example.COM:80/Api?Token=AbC")).toBe(
      "http://example.com/Api?Token=AbC",
    );
  });

  it("去掉片段", () => {
    expect(normalizeUrl("https://example.com/page#section")).toBe("https://example.com/page");
  });

  it("根路径统一为斜杠", () => {
    expect(normalizeUrl("https://example.com")).toBe("https://example.com/");
  });

  it("拒绝非 http/https 与无效地址", () => {
    expect(normalizeUrl("ftp://example.com")).toBeNull();
    expect(normalizeUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeUrl("not a url")).toBeNull();
    expect(normalizeUrl("")).toBeNull();
  });
});

describe("isSupportedPageUrl", () => {
  it("只接受 http/https", () => {
    expect(isSupportedPageUrl("http://nas:5000/")).toBe(true);
    expect(isSupportedPageUrl("https://example.com")).toBe(true);
    expect(isSupportedPageUrl("chrome://extensions")).toBe(false);
    expect(isSupportedPageUrl("about:blank")).toBe(false);
  });
});

describe("parseAddPageTarget", () => {
  it("读取 url 与 title", () => {
    expect(
      parseAddPageTarget("?url=https%3A%2F%2Fexample.com%2Fa%23x&title=Example"),
    ).toEqual({ url: "https://example.com/a", title: "Example" });
  });

  it("标题缺失时回退到域名", () => {
    expect(parseAddPageTarget("?url=https%3A%2F%2Fexample.com%2F")).toEqual({
      url: "https://example.com/",
      title: "example.com",
    });
  });

  it("非法或非 http/https 地址返回 null", () => {
    expect(parseAddPageTarget("")).toBeNull();
    expect(parseAddPageTarget("?url=not-a-url")).toBeNull();
    expect(parseAddPageTarget("?url=chrome%3A%2F%2Fextensions")).toBeNull();
    expect(parseAddPageTarget("?title=Example")).toBeNull();
  });
});
