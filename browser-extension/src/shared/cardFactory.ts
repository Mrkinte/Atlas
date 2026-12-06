import {
  DEFAULT_CARD_WIDTH,
  MOBILE_GRID_COLS,
  cardToLayoutCard,
  clampCardWidth,
  planAppendPositions,
  type LayoutRect,
} from "./layout";
import type { Card, CreateCardRequest, ServiceCardData } from "./types";

export interface BuildServiceCardInput {
  url: string;
  name: string;
  groupUuid: string;
  /** 「仅登录可见」开关打开时为 true */
  onlyVisible: boolean;
  desktopCols: number;
  /** 卡片宽度（列），1~4，默认 2 */
  width?: number;
  existingCards?: Card[];
  description?: string;
  icon?: string | null;
}

export interface CardPlacement {
  sm: LayoutRect;
  lg: LayoutRect;
}

export function buildServiceCardData(input: BuildServiceCardInput): ServiceCardData {
  return {
    name: input.name,
    description: input.description ?? "",
    hostMode: "manual",
    protocol: "auto",
    port: null,
    path: "",
    url1: input.url,
    url2: "",
    url3: "",
    icon: input.icon ?? "",
    openMethod: "_blank",
  };
}

/** 各分组独立布局，位置计算只应参考目标分组内的卡片 */
export function cardsOfGroup(cards: Card[], groupUuid: string): Card[] {
  return cards.filter((card) => card.groupUuid === groupUuid);
}

/** 一次算好整批位置，避免并发创建时互相覆盖 */
export function planCardPlacements(
  existingCards: Card[],
  desktopCols: number,
  count: number,
  width: number = DEFAULT_CARD_WIDTH,
): CardPlacement[] {
  const existing = existingCards.map(cardToLayoutCard);
  const cardWidth = Math.min(clampCardWidth(width), Math.max(1, desktopCols));
  const sm = planAppendPositions(existing, "sm", cardWidth, 1, MOBILE_GRID_COLS, count);
  const lg = planAppendPositions(
    existing,
    "lg",
    cardWidth,
    1,
    Math.max(1, desktopCols),
    count,
  );

  return sm.map((rect, index) => ({ sm: rect, lg: lg[index] }));
}

function toCreateRequest(
  input: BuildServiceCardInput,
  placement: CardPlacement,
): CreateCardRequest {
  return {
    uuid: crypto.randomUUID(),
    smX: placement.sm.x,
    smY: placement.sm.y,
    smWidth: placement.sm.width,
    smHeight: placement.sm.height,
    lgX: placement.lg.x,
    lgY: placement.lg.y,
    lgWidth: placement.lg.width,
    lgHeight: placement.lg.height,
    minWidth: 1,
    minHeight: 1,
    // isVisible 的后端语义是匿名可见，开关表达的是「仅登录可见」
    isVisible: !input.onlyVisible,
    mobileVisible: true,
    type: "ServiceCard",
    groupUuid: input.groupUuid,
    data: buildServiceCardData(input),
  };
}

export function buildCreateServiceCardRequestAt(
  input: BuildServiceCardInput,
  placement: CardPlacement,
): CreateCardRequest {
  return toCreateRequest(input, placement);
}

export function buildCreateServiceCardRequest(input: BuildServiceCardInput): CreateCardRequest {
  const [placement] = planCardPlacements(
    cardsOfGroup(input.existingCards ?? [], input.groupUuid),
    input.desktopCols,
    1,
    input.width,
  );

  return toCreateRequest(input, placement);
}
