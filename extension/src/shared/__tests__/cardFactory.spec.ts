import { describe, expect, it } from "vitest";
import type { Card } from "../types";
import { buildCreateServiceCardRequest, planCardPlacements } from "../cardFactory";

function makeCard(index: number): Card {
  return {
    uuid: `card-${index}`,
    smX: index,
    smY: 0,
    smWidth: 1,
    smHeight: 1,
    lgX: index,
    lgY: 0,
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

describe("buildCreateServiceCardRequest", () => {
  it("生成 POST /api/cards 的全部字段", () => {
    const request = buildCreateServiceCardRequest({
      url: "https://example.com/",
      name: "Example",
      groupUuid: "group-1",
      onlyVisible: true,
      desktopCols: 16,
    });

    expect(Object.keys(request).sort()).toEqual(
      [
        "uuid",
        "smX",
        "smY",
        "smWidth",
        "smHeight",
        "lgX",
        "lgY",
        "lgWidth",
        "lgHeight",
        "minWidth",
        "minHeight",
        "isVisible",
        "mobileVisible",
        "type",
        "groupUuid",
        "data",
      ].sort(),
    );

    expect(request.uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(request.type).toBe("ServiceCard");
    expect(request.groupUuid).toBe("group-1");
    expect(request.minWidth).toBe(1);
    expect(request.minHeight).toBe(1);
    expect(request.mobileVisible).toBe(true);
  });

  it("isVisible 是匿名可见，与「仅登录可见」开关相反", () => {
    const visibleToAnonymous = buildCreateServiceCardRequest({
      url: "https://example.com/",
      name: "Example",
      groupUuid: "group",
      onlyVisible: false,
      desktopCols: 16,
    });
    const loginOnly = buildCreateServiceCardRequest({
      url: "https://example.com/",
      name: "Example",
      groupUuid: "group",
      onlyVisible: true,
      desktopCols: 16,
    });

    expect(visibleToAnonymous.isVisible).toBe(true);
    expect(loginOnly.isVisible).toBe(false);
  });

  it("data 使用 ServiceCard 手动模式默认值", () => {
    const request = buildCreateServiceCardRequest({
      url: "http://nas:5000/",
      name: "NAS",
      description: "家庭存储",
      icon: "/uploads/icon.png",
      groupUuid: "group",
      onlyVisible: false,
      desktopCols: 16,
    });

    expect(request.data).toEqual({
      name: "NAS",
      description: "家庭存储",
      hostMode: "manual",
      protocol: "auto",
      port: null,
      path: "",
      url1: "http://nas:5000/",
      url2: "",
      url3: "",
      icon: "/uploads/icon.png",
      openMethod: "_blank",
    });
  });

  it("只按目标分组的卡片计算位置", () => {
    const otherGroupCards = [0, 1, 2, 3].map((index) => ({
      ...makeCard(index),
      groupUuid: "other-group",
    }));

    const request = buildCreateServiceCardRequest({
      url: "https://example.com/",
      name: "Example",
      groupUuid: "group",
      onlyVisible: false,
      desktopCols: 16,
      existingCards: otherGroupCards,
    });

    expect(request.smX).toBe(0);
    expect(request.smY).toBe(0);
    expect(request.lgX).toBe(0);
    expect(request.lgY).toBe(0);
  });

  it("默认宽度为 2，可指定 1~4 列", () => {
    const byDefault = buildCreateServiceCardRequest({
      url: "https://example.com/",
      name: "Example",
      groupUuid: "group",
      onlyVisible: false,
      desktopCols: 16,
    });

    expect(byDefault.smWidth).toBe(2);
    expect(byDefault.lgWidth).toBe(2);
    expect(byDefault.smHeight).toBe(1);

    const wide = buildCreateServiceCardRequest({
      url: "https://example.com/",
      name: "Example",
      groupUuid: "group",
      onlyVisible: false,
      desktopCols: 16,
      width: 4,
    });

    expect(wide.smWidth).toBe(4);
    expect(wide.lgWidth).toBe(4);
    expect(wide.minWidth).toBe(1);
  });

  it("按宽度预留整批位置，移动端一行放两张 2 列卡片", () => {
    const placements = planCardPlacements([], 12, 3, 2);

    expect(placements.map((item) => `${item.sm.x},${item.sm.y}`)).toEqual([
      "0,0",
      "2,0",
      "0,1",
    ]);
    expect(placements.map((item) => `${item.lg.x},${item.lg.y}`)).toEqual([
      "0,0",
      "2,0",
      "4,0",
    ]);
  });

  it("移动端按 4 列、桌面端按 desktopCols 追加位置", () => {
    const existingCards = [0, 1, 2, 3].map(makeCard);

    const request = buildCreateServiceCardRequest({
      url: "https://example.com/",
      name: "Example",
      groupUuid: "group",
      onlyVisible: false,
      desktopCols: 16,
      existingCards,
    });

    expect(request.smX).toBe(0);
    expect(request.smY).toBe(1);
    expect(request.lgX).toBe(4);
    expect(request.lgY).toBe(0);
  });
});
