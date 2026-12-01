import { describe, expect, it, vi } from "vitest";
import { planCardPlacements } from "../cardFactory";
import { collectServiceCardUrls } from "../duplicate";
import { createIconResolver, splitImportCandidates } from "../import";
import type { Card } from "../types";

function makeCard(index: number, cols: number): Card {
  return {
    uuid: `card-${index}`,
    smX: index % 4,
    smY: Math.floor(index / 4),
    smWidth: 1,
    smHeight: 1,
    lgX: index % cols,
    lgY: Math.floor(index / cols),
    lgWidth: 1,
    lgHeight: 1,
    minWidth: 1,
    minHeight: 1,
    isVisible: true,
    mobileVisible: true,
    type: "ServiceCard",
    groupUuid: "group",
    data: null,
  };
}

function overlaps(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

describe("planCardPlacements", () => {
  it("同批位置互不重叠", () => {
    const placements = planCardPlacements([], 16, 9);

    for (let i = 0; i < placements.length; i += 1) {
      for (let j = i + 1; j < placements.length; j += 1) {
        expect(overlaps(placements[i].sm, placements[j].sm)).toBe(false);
        expect(overlaps(placements[i].lg, placements[j].lg)).toBe(false);
      }
    }
  });

  it("移动端固定 4 列", () => {
    const placements = planCardPlacements([], 16, 5, 1);
    expect(placements.map((item) => item.sm.x)).toEqual([0, 1, 2, 3, 0]);
    expect(placements.map((item) => item.sm.y)).toEqual([0, 0, 0, 0, 1]);
  });

  it("桌面端按 desktopCols 换行", () => {
    const placements = planCardPlacements([], 6, 8, 1);
    expect(placements.at(-2)).toMatchObject({ lg: { x: 0, y: 1 } });
    expect(placements.at(-1)).toMatchObject({ lg: { x: 1, y: 1 } });
  });

  it("接在已有卡片之后", () => {
    const cards = [0, 1, 2, 3].map((index) => makeCard(index, 16));
    const [placement] = planCardPlacements(cards, 16, 1);

    expect(placement.sm).toMatchObject({ x: 0, y: 1 });
    expect(placement.lg).toMatchObject({ x: 4, y: 0 });
  });
});

describe("createIconResolver", () => {
  it("同一站点只请求一次图标", async () => {
    const fetchIcon = vi.fn(async () => "/uploads/icon.png");
    const resolve = createIconResolver(fetchIcon);

    const [first, second] = await Promise.all([
      resolve("https://example.com/a"),
      resolve("https://example.com/b"),
    ]);
    const third = await resolve("https://example.com/c");

    expect(fetchIcon).toHaveBeenCalledTimes(1);
    expect(first).toBe("/uploads/icon.png");
    expect(second).toBe("/uploads/icon.png");
    expect(third).toBe("/uploads/icon.png");
  });

  it("不同站点分别请求，失败结果缓存为空", async () => {
    const fetchIcon = vi.fn(async (url: string) =>
      url.includes("bad") ? Promise.reject(new Error("boom")) : "/uploads/ok.png",
    );
    const resolve = createIconResolver(fetchIcon);

    expect(await resolve("https://bad.example.com/a")).toBeNull();
    expect(await resolve("https://bad.example.com/b")).toBeNull();
    expect(await resolve("https://good.example.com/a")).toBe("/uploads/ok.png");

    expect(fetchIcon).toHaveBeenCalledTimes(2);
  });
});

describe("splitImportCandidates", () => {
  const bookmarks = [
    { id: "a", title: "A", url: "https://example.com/#a" },
    { id: "b", title: "B", url: "https://example.com/" },
    { id: "c", title: "C", url: "http://nas:5000/" },
    { id: "d", title: "D", url: "ftp://nas.local/" },
  ];

  it("跳过已有卡片并忽略片段与大小写差异", () => {
    const existing = new Set(["https://example.com/"]);
    const result = splitImportCandidates(bookmarks, existing, true);

    expect(result.pending.map((item) => item.id)).toEqual(["c", "d"]);
    expect(result.skipped.map((item) => item.id)).toEqual(["a", "b"]);
  });

  it("同批重复的网址只保留第一个", () => {
    const result = splitImportCandidates(bookmarks, new Set(), true);
    expect(result.pending.map((item) => item.id)).toEqual(["a", "c", "d"]);
    expect(result.skipped.map((item) => item.id)).toEqual(["b"]);
  });

  it("与已有卡片网址集合配合", () => {
    const cards: Card[] = [
      {
        ...makeCard(0, 16),
        data: { url1: "https://Example.com/#saved", url2: "", url3: "" },
      },
    ];

    const result = splitImportCandidates(bookmarks, collectServiceCardUrls(cards), true);
    expect(result.pending.map((item) => item.id)).toEqual(["c", "d"]);
    expect(result.skipped.map((item) => item.id)).toEqual(["a", "b"]);
  });

  it("关闭跳过时全部进入待创建", () => {
    const existing = new Set(["https://example.com/"]);
    const result = splitImportCandidates(bookmarks, existing, false);

    expect(result.pending).toHaveLength(bookmarks.length);
    expect(result.skipped).toHaveLength(0);
  });
});
