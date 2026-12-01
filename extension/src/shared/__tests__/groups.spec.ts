import { describe, expect, it } from "vitest";
import { resolveGroupSelection } from "../groups";
import type { CardGroup } from "../types";

const groups: CardGroup[] = [
  { uuid: "g1", name: "常用", sortOrder: 0, collapsed: false },
  { uuid: "g2", name: "工作", sortOrder: 1, collapsed: false },
];

describe("resolveGroupSelection", () => {
  it("沿用上次有效的分组", () => {
    expect(resolveGroupSelection(groups, "g2")).toEqual({ uuid: "g2", fellBack: false });
  });

  it("上次分组不存在时回退到第一个并标记", () => {
    expect(resolveGroupSelection(groups, "gone")).toEqual({ uuid: "g1", fellBack: true });
  });

  it("没有历史记录时不提示回退", () => {
    expect(resolveGroupSelection(groups, null)).toEqual({ uuid: "g1", fellBack: false });
  });

  it("没有分组时返回空", () => {
    expect(resolveGroupSelection([], "g1")).toEqual({ uuid: null, fellBack: false });
  });
});
