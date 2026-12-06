import { describe, expect, it } from "vitest";
import {
  clampCardWidth,
  findAppendPosition,
  planAppendPositions,
  type LayoutCard,
  type LayoutRect,
} from "../layout";

function card(sm: LayoutRect, lg: LayoutRect = sm): LayoutCard {
  return { sm, lg };
}

function overlaps(a: LayoutRect, b: LayoutRect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

describe("findAppendPosition", () => {
  it("空列表从左上角开始", () => {
    expect(findAppendPosition([], "sm", 1, 1, 4)).toEqual({ x: 0, y: 0 });
  });

  it("右侧放得下时接在当前行末尾", () => {
    const cards = [card({ x: 0, y: 0, width: 2, height: 1 })];
    expect(findAppendPosition(cards, "sm", 2, 1, 4)).toEqual({ x: 2, y: 0 });
  });

  it("右侧放不下时另起一行", () => {
    const cards = [card({ x: 0, y: 0, width: 3, height: 1 })];
    expect(findAppendPosition(cards, "sm", 2, 1, 4)).toEqual({ x: 0, y: 1 });
  });

  it("最后一行有空位但被跨行卡片占用时另起一行", () => {
    const cards = [
      card({ x: 2, y: 0, width: 2, height: 2 }),
      card({ x: 0, y: 1, width: 2, height: 1 }),
    ];
    expect(findAppendPosition(cards, "sm", 2, 1, 4)).toEqual({ x: 0, y: 2 });
  });

  it("最后一行右侧放不下时优先补下一行空位，而不是跳到整组底部", () => {
    const cards = [
      card({ x: 0, y: 0, width: 1, height: 3 }),
      card({ x: 1, y: 0, width: 3, height: 1 }),
    ];
    expect(findAppendPosition(cards, "sm", 1, 1, 4)).toEqual({ x: 1, y: 1 });
  });

  it("跨行卡片旁的空位不把新卡片推到底部", () => {
    const cards = [card({ x: 0, y: 0, width: 1, height: 5 })];
    expect(findAppendPosition(cards, "sm", 1, 1, 4)).toEqual({ x: 1, y: 0 });
  });
});

describe("clampCardWidth", () => {
  it("超出 1~4 时按边界收敛，非数字回退默认宽度", () => {
    expect(clampCardWidth(0)).toBe(1);
    expect(clampCardWidth(9)).toBe(4);
    expect(clampCardWidth(2.6)).toBe(3);
    expect(clampCardWidth(null)).toBe(2);
    expect(clampCardWidth(Number.NaN)).toBe(2);
  });
});

describe("planAppendPositions", () => {
  it("同一批卡片逐张预留且互不重叠", () => {
    const positions = planAppendPositions([], "sm", 2, 1, 4, 3);
    expect(positions).toEqual([
      { x: 0, y: 0, width: 2, height: 1 },
      { x: 2, y: 0, width: 2, height: 1 },
      { x: 0, y: 1, width: 2, height: 1 },
    ]);

    for (let i = 0; i < positions.length; i += 1) {
      for (let j = i + 1; j < positions.length; j += 1) {
        expect(overlaps(positions[i], positions[j])).toBe(false);
      }
    }
  });

  it("移动端每行 4 列", () => {
    const positions = planAppendPositions([], "sm", 1, 1, 4, 5);
    expect(positions.map((item) => `${item.x},${item.y}`)).toEqual([
      "0,0",
      "1,0",
      "2,0",
      "3,0",
      "0,1",
    ]);
  });

  it("桌面端使用传入的列数", () => {
    const positions = planAppendPositions([], "lg", 1, 1, 16, 17);
    expect(positions.at(-1)).toEqual({ x: 0, y: 1, width: 1, height: 1 });
  });
});
