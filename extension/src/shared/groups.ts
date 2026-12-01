import type { CardGroup } from "./types";

export interface GroupSelection {
  uuid: string | null;
  /** 上次使用的分组已不存在，需要提示用户 */
  fellBack: boolean;
}

export function resolveGroupSelection(
  groups: CardGroup[],
  lastUuid: string | null,
): GroupSelection {
  if (groups.length === 0) return { uuid: null, fellBack: false };

  const matched = lastUuid ? groups.find((group) => group.uuid === lastUuid) : undefined;
  if (matched) return { uuid: matched.uuid, fellBack: false };

  return { uuid: groups[0].uuid, fellBack: Boolean(lastUuid) };
}
