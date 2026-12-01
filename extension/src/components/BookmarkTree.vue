<script setup lang="ts">
import type { BookmarkRow } from "../shared/bookmarks";

const props = defineProps<{
  rows: BookmarkRow[];
  selectedIds: Set<string>;
  leafIdsByFolder: Map<string, string[]>;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  (event: "toggle-leaf", id: string, checked: boolean): void;
  (event: "toggle-folder", folderId: string, checked: boolean): void;
  (event: "toggle-expand", id: string): void;
}>();

function folderSelection(folderId: string): { checked: boolean; indeterminate: boolean } {
  const leaves = props.leafIdsByFolder.get(folderId) ?? [];
  if (leaves.length === 0) return { checked: false, indeterminate: false };

  let picked = 0;
  for (const leaf of leaves) {
    if (props.selectedIds.has(leaf)) picked += 1;
  }

  return {
    checked: picked === leaves.length,
    indeterminate: picked > 0 && picked < leaves.length,
  };
}
</script>

<template>
  <div class="tree" role="tree" aria-label="书签列表">
    <div
      v-for="row in rows"
      :key="row.id"
      class="tree__row"
      :class="{ 'tree__row--folder': row.kind === 'folder' }"
      role="treeitem"
      :aria-level="row.depth + 1"
      :aria-expanded="row.kind === 'folder' ? row.expanded : undefined"
      :style="{ paddingLeft: `${6 + row.depth * 16}px` }"
    >
      <button
        v-if="row.kind === 'folder'"
        type="button"
        class="tree__chevron"
        :class="{ 'tree__chevron--open': row.expanded }"
        :aria-label="row.expanded ? `折叠 ${row.title}` : `展开 ${row.title}`"
        @click="emit('toggle-expand', row.id)"
      >
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" />
        </svg>
      </button>
      <span v-else class="tree__chevron tree__chevron--empty" aria-hidden="true"></span>

      <template v-if="row.kind === 'folder'">
        <input
          :id="`tree-${row.id}`"
          type="checkbox"
          class="tree__checkbox"
          :checked="folderSelection(row.id).checked"
          :indeterminate="folderSelection(row.id).indeterminate"
          :disabled="disabled"
          @change="
            emit('toggle-folder', row.id, ($event.target as HTMLInputElement).checked)
          "
        />
        <label class="tree__label tree__label--folder" :for="`tree-${row.id}`">
          <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
            <path
              d="M1.5 4.2c0-.7.5-1.2 1.2-1.2h3l1.3 1.5h6.3c.7 0 1.2.5 1.2 1.2v6.1c0 .7-.5 1.2-1.2 1.2H2.7c-.7 0-1.2-.5-1.2-1.2z"
              fill="none"
              stroke="currentColor"
              stroke-width="1.2"
            />
          </svg>
          <span class="tree__title">{{ row.title }}</span>
        </label>
        <span class="tree__count">{{ row.bookmarkCount }}</span>
      </template>

      <template v-else>
        <input
          :id="`tree-${row.id}`"
          type="checkbox"
          class="tree__checkbox"
          :checked="selectedIds.has(row.id)"
          :disabled="disabled"
          @change="
            emit('toggle-leaf', row.id, ($event.target as HTMLInputElement).checked)
          "
        />
        <label class="tree__label" :for="`tree-${row.id}`" :title="row.url">
          <span class="tree__title">{{ row.title }}</span>
        </label>
      </template>
    </div>
  </div>
</template>

<style scoped>
.tree {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.tree__row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
  padding-right: 6px;
  border-radius: 5px;
}

.tree__row:hover {
  background: var(--atlas-surface-muted);
}

.tree__chevron {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--atlas-muted);
}

.tree__chevron svg {
  transition: transform 0.15s ease;
}

.tree__chevron--open svg {
  transform: rotate(90deg);
}

.tree__chevron--empty {
  visibility: hidden;
}

.tree__checkbox {
  flex: none;
  width: 14px;
  height: 14px;
  margin: 0;
  accent-color: var(--atlas-primary);
}

.tree__label {
  display: flex;
  flex: 1;
  gap: 5px;
  align-items: center;
  min-width: 0;
  font-size: 12px;
  color: var(--atlas-fg);
  cursor: pointer;
}

.tree__label--folder {
  font-weight: 600;
}

.tree__label svg {
  flex: none;
  color: var(--atlas-muted);
}

.tree__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tree__count {
  flex: none;
  font-size: 10px;
  color: var(--atlas-muted);
}
</style>
