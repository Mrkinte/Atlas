import { describe, expect, it } from "vitest";
import type { Card } from "../types";
import { isDuplicateUrl } from "../duplicate";

function makeCard(type: string, data: Record<string, unknown> | null): Card {
  return {
    uuid: "00000000-0000-0000-0000-000000000000",
    smX: 0,
    smY: 0,
    smWidth: 1,
    smHeight: 1,
    lgX: 0,
    lgY: 0,
    lgWidth: 1,
    lgHeight: 1,
    minWidth: 1,
    minHeight: 1,
    isVisible: true,
    mobileVisible: true,
    type,
    groupUuid: "group",
    data,
  };
}

describe("isDuplicateUrl", () => {
  const cards = [
    makeCard("ServiceCard", {
      url1: "https://Example.com:443/#first",
      url2: "http://nas:5000/",
      url3: "",
    }),
    makeCard("OtherCard", { url1: "https://other.example.com/" }),
  ];

  it("忽略默认端口、片段与主机大小写", () => {
    expect(isDuplicateUrl(cards, "https://example.com/")).toBe(true);
    expect(isDuplicateUrl(cards, "HTTPS://EXAMPLE.COM/#another")).toBe(true);
  });

  it("比较 url2 与 url3", () => {
    expect(isDuplicateUrl(cards, "http://nas:5000/#path")).toBe(true);
  });

  it("只比较 ServiceCard", () => {
    expect(isDuplicateUrl(cards, "https://other.example.com/")).toBe(false);
  });

  it("无效地址不视为重复", () => {
    expect(isDuplicateUrl(cards, "not a url")).toBe(false);
  });
});
