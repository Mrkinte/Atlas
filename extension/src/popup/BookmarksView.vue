<script setup lang="ts">
import { onMounted } from "vue";
import AppButton from "../components/AppButton.vue";
import BookmarkTree from "../components/BookmarkTree.vue";
import EmptyState from "../components/EmptyState.vue";
import GroupSelect from "../components/GroupSelect.vue";
import ImportSummary from "../components/ImportSummary.vue";
import ProgressBar from "../components/ProgressBar.vue";
import Spinner from "../components/Spinner.vue";
import StatusBanner from "../components/StatusBanner.vue";
import ToggleSwitch from "../components/ToggleSwitch.vue";
import { useBookmarkImport } from "../composables/useBookmarkImport";
import type { CardGroup } from "../shared/types";

const props = defineProps<{
  groups: CardGroup[];
  groupUuid: string | null;
  groupsLoading: boolean;
  groupsError: string | null;
  groupsNotice: string | null;
  onlyVisible: boolean;
}>();

const emit = defineEmits<{
  (event: "update:groupUuid", value: string): void;
  (event: "update:onlyVisible", value: boolean): void;
  (event: "unauthorized"): void;
  (event: "group-missing"): void;
}>();

const {
  loading,
  loadError,
  query,
  selectedIds,
  skipExisting,
  fetchIcons,
  importing,
  cancelRequested,
  progress,
  progressPercent,
  failures,
  summary,
  error,
  rows,
  selectedCount,
  leafIdsByFolder,
  load,
  toggleExpanded,
  toggleBookmark,
  toggleFolder,
  selectVisible,
  clearSelection,
  startImport,
  cancel,
  retryFailed,
} = useBookmarkImport({
  getGroupUuid: () => props.groupUuid,
  getOnlyVisible: () => props.onlyVisible,
  onUnauthorized: () => emit("unauthorized"),
  onGroupMissing: () => emit("group-missing"),
});

onMounted(() => {
  void load();
});
</script>

<template>
  <div class="bookmarks-view">
    <div v-if="loading" class="bookmarks-view__center">
      <Spinner size="lg" />
    </div>

    <template v-else>
      <StatusBanner v-if="loadError" tone="error" title="读取书签失败">
        {{ loadError }}
        <template #actions>
          <AppButton variant="secondary" size="sm" @click="load()">重试</AppButton>
        </template>
      </StatusBanner>

      <div class="bookmarks-view__search">
        <input
          v-model="query"
          class="bookmarks-view__input"
          type="search"
          placeholder="搜索标题或网址"
          aria-label="搜索书签"
          :disabled="importing"
        />
      </div>

      <div class="bookmarks-view__toolbar">
        <span class="bookmarks-view__count">已选 {{ selectedCount }} 个</span>
        <AppButton variant="ghost" size="sm" :disabled="importing" @click="selectVisible">
          全选当前结果
        </AppButton>
        <AppButton
          variant="ghost"
          size="sm"
          :disabled="importing || selectedCount === 0"
          @click="clearSelection"
        >
          清空选择
        </AppButton>
      </div>

      <div class="bookmarks-view__tree">
        <BookmarkTree
          v-if="rows.length > 0"
          :rows="rows"
          :selected-ids="selectedIds"
          :leaf-ids-by-folder="leafIdsByFolder"
          :disabled="importing"
          @toggle-leaf="toggleBookmark"
          @toggle-folder="toggleFolder"
          @toggle-expand="toggleExpanded"
        />
        <EmptyState
          v-else
          :title="query ? '没有匹配的书签' : '没有可导入的书签'"
          :description="query ? '换个关键词试试' : '只支持 http / https 书签'"
        />
      </div>

      <GroupSelect
        :model-value="groupUuid"
        :groups="groups"
        :loading="groupsLoading"
        :error="groupsError"
        :notice="groupsNotice"
        :disabled="importing"
        @update:model-value="emit('update:groupUuid', $event)"
      />

      <div class="preference">
        <div>
          <p class="preference__title">跳过已存在网址</p>
          <p class="preference__hint">与已有卡片或同批书签重复时跳过</p>
        </div>
        <ToggleSwitch v-model="skipExisting" label="跳过已存在网址" :disabled="importing" />
      </div>

      <div class="preference">
        <div>
          <p class="preference__title">自动获取网站图标</p>
          <p class="preference__hint">同一站点只请求一次，书签较多时导入会变慢</p>
        </div>
        <ToggleSwitch v-model="fetchIcons" label="自动获取网站图标" :disabled="importing" />
      </div>

      <div class="preference">
        <div>
          <p class="preference__title">仅登录可见</p>
          <p class="preference__hint">关闭后匿名访客也能看到导入的卡片</p>
        </div>
        <ToggleSwitch
          :model-value="onlyVisible"
          label="仅登录可见"
          :disabled="importing"
          @update:model-value="emit('update:onlyVisible', $event)"
        />
      </div>

      <StatusBanner v-if="error" tone="error">{{ error }}</StatusBanner>

      <AppButton
        block
        :loading="importing"
        :disabled="importing || selectedCount === 0 || !groupUuid"
        @click="startImport()"
      >
        导入选中书签{{ selectedCount > 0 ? `（${selectedCount}）` : "" }}
      </AppButton>

      <section v-if="importing" class="import-progress" aria-live="polite">
        <ProgressBar :value="progressPercent" />
        <p class="import-progress__line">
          正在导入 {{ progress.done }} / {{ progress.total }}
        </p>
        <p class="import-progress__stats">
          成功 {{ progress.success }} · 跳过 {{ progress.skipped }} · 失败 {{ progress.failed }}
        </p>
        <AppButton
          variant="secondary"
          size="sm"
          :disabled="cancelRequested"
          @click="cancel"
        >
          {{ cancelRequested ? "正在取消…" : "取消导入" }}
        </AppButton>
      </section>

      <ImportSummary
        v-if="summary && !importing"
        :summary="summary"
        :failures="failures"
        @retry="retryFailed()"
      />
    </template>
  </div>
</template>

<style scoped>
.bookmarks-view {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.bookmarks-view__center {
  display: flex;
  justify-content: center;
  padding: 40px 0;
}

.bookmarks-view__input {
  width: 100%;
  padding: 7px 9px;
  border: 1px solid var(--atlas-border);
  border-radius: var(--atlas-radius-sm);
  background: var(--atlas-input-bg);
}

.bookmarks-view__input:focus {
  border-color: var(--atlas-primary);
}

.bookmarks-view__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}

.bookmarks-view__count {
  margin-right: auto;
  font-size: 11px;
  color: var(--atlas-muted);
}

.bookmarks-view__tree {
  max-height: 230px;
  overflow-y: auto;
  border: 1px solid var(--atlas-border);
  border-radius: var(--atlas-radius);
  background: var(--atlas-surface);
}

.preference {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
}

.preference__title {
  margin: 0;
  font-size: 13px;
}

.preference__hint {
  margin: 1px 0 0;
  font-size: 11px;
  color: var(--atlas-muted);
}

.import-progress {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  border: 1px solid var(--atlas-border);
  border-radius: var(--atlas-radius);
  background: var(--atlas-surface);
}

.import-progress__line {
  margin: 0;
  font-size: 12px;
}

.import-progress__stats {
  margin: 0;
  font-size: 11px;
  color: var(--atlas-muted);
}
</style>
