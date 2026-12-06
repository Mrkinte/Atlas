import type { Card } from "./types";

export interface LayoutRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutCard {
  sm: LayoutRect;
  lg: LayoutRect;
}

export type LayoutKey = "sm" | "lg";

export const MOBILE_GRID_COLS = 4;
export const DEFAULT_DESKTOP_COLS = 16;

export const MIN_CARD_WIDTH = 1;
export const MAX_CARD_WIDTH = 4;
export const DEFAULT_CARD_WIDTH = 2;

/** 移动端只有 4 列，宽度超出范围时按边界收敛 */
export function clampCardWidth(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_CARD_WIDTH;
  return Math.min(MAX_CARD_WIDTH, Math.max(MIN_CARD_WIDTH, Math.round(value)));
}

export function cardToLayoutCard(card: Card): LayoutCard {
  return {
    sm: { x: card.smX, y: card.smY, width: card.smWidth, height: card.smHeight },
    lg: { x: card.lgX, y: card.lgY, width: card.lgWidth, height: card.lgHeight },
  };
}

/** 先接最后一行最右侧，再从该行往下逐行找空位，避免被跨行卡片直接推到整组底部 */
export function findAppendPosition(
  cards: LayoutCard[],
  key: LayoutKey,
  width: number,
  height: number,
  cols: number,
): { x: number; y: number } {
  if (cards.length === 0) return { x: 0, y: 0 };

  const layouts = cards.map((card) => card[key]);

  let lastRowY = 0;
  let bottom = 0;
  for (const layout of layouts) {
    lastRowY = Math.max(lastRowY, layout.y);
    bottom = Math.max(bottom, layout.y + layout.height);
  }

  const fits = (x: number, y: number): boolean =>
    layouts.every(
      (layout) =>
        x + width <= layout.x ||
        layout.x + layout.width <= x ||
        y + height <= layout.y ||
        layout.y + layout.height <= y,
    );

  const rightEdge = layouts.reduce(
    (max, layout) => (layout.y === lastRowY ? Math.max(max, layout.x + layout.width) : max),
    0,
  );

  // 最后一行右侧放不下时继续往下一行找，而不是直接落到 max(y + height)
  for (let y = lastRowY; y < bottom; y += 1) {
    const startX = y === lastRowY ? rightEdge : 0;
    for (let x = startX; x + width <= cols; x += 1) {
      if (fits(x, y)) return { x, y };
    }
  }

  return { x: 0, y: bottom };
}

export function planAppendPositions(
  cards: LayoutCard[],
  key: LayoutKey,
  width: number,
  height: number,
  cols: number,
  count: number,
): LayoutRect[] {
  const queue = [...cards];
  const result: LayoutRect[] = [];

  for (let index = 0; index < count; index += 1) {
    const position = findAppendPosition(queue, key, width, height, cols);
    const rect = { ...position, width, height };
    result.push(rect);

    const placeholder: LayoutCard = {
      sm: { x: 0, y: 0, width: 0, height: 0 },
      lg: { x: 0, y: 0, width: 0, height: 0 },
    };
    placeholder[key] = rect;
    queue.push(placeholder);
  }

  return result;
}
