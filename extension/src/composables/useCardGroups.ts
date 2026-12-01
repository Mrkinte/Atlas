import { computed, ref } from "vue";
import { listCardGroups } from "../services/groups";
import { getLastGroupUuid, setLastGroupUuid } from "../services/storage";
import { describeAtlasError } from "../shared/errors";
import { resolveGroupSelection } from "../shared/groups";
import type { CardGroup } from "../shared/types";

export function useCardGroups() {
  const groups = ref<CardGroup[]>([]);
  const selectedUuid = ref<string | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);
  const notice = ref<string | null>(null);

  const selectedGroup = computed(
    () => groups.value.find((group) => group.uuid === selectedUuid.value) ?? null,
  );
  const selectedName = computed(() => selectedGroup.value?.name ?? "");

  async function load(): Promise<void> {
    loading.value = true;
    error.value = null;
    try {
      const [list, lastUuid] = await Promise.all([listCardGroups(), getLastGroupUuid()]);
      groups.value = [...list].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
      );

      const selection = resolveGroupSelection(groups.value, lastUuid);
      selectedUuid.value = selection.uuid;

      if (selection.fellBack) {
        notice.value = "上次使用的分组已不存在，已切换到第一个分组";
        await setLastGroupUuid(selection.uuid);
      } else if (selection.uuid && selection.uuid !== lastUuid) {
        await setLastGroupUuid(selection.uuid);
      }
    } catch (loadError) {
      error.value = describeAtlasError(loadError).message;
    } finally {
      loading.value = false;
    }
  }

  async function select(uuid: string): Promise<void> {
    selectedUuid.value = uuid;
    notice.value = null;
    await setLastGroupUuid(uuid);
  }

  /** 404 之后重新拉取分组，尽量保留用户原来的选择 */
  async function refreshAfterMissing(): Promise<void> {
    const previous = selectedUuid.value;
    await load();

    if (previous && groups.value.some((group) => group.uuid === previous)) {
      selectedUuid.value = previous;
      notice.value = null;
      return;
    }

    notice.value = selectedName.value
      ? `目标分组已不存在，已切换到「${selectedName.value}」`
      : "目标分组已不存在，请先在 Atlas 中创建分组";
  }

  return {
    groups,
    selectedUuid,
    selectedGroup,
    selectedName,
    loading,
    error,
    notice,
    load,
    select,
    refreshAfterMissing,
  };
}
