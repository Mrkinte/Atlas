<script setup lang="ts">
import { onMounted } from "vue";
import browser from "webextension-polyfill";
import AppButton from "../components/AppButton.vue";
import EmptyState from "../components/EmptyState.vue";
import GroupSelect from "../components/GroupSelect.vue";
import PagePreview from "../components/PagePreview.vue";
import Spinner from "../components/Spinner.vue";
import StatusBanner from "../components/StatusBanner.vue";
import ToggleSwitch from "../components/ToggleSwitch.vue";
import { useAddCurrentPage } from "../composables/useAddCurrentPage";
import type { Card, CardGroup } from "../shared/types";

const props = defineProps<{
  cards: Card[];
  desktopCols: number;
  serverUrl: string | null;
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
  unsupported,
  loadError,
  pageUrl,
  pageTitle,
  urlInvalid,
  name,
  description,
  duplicateNotice,
  submitting,
  success,
  error,
  init,
  submit,
  addAnother,
} = useAddCurrentPage({
  getGroupUuid: () => props.groupUuid,
  getGroupName: () => props.groups.find((group) => group.uuid === props.groupUuid)?.name ?? "",
  getOnlyVisible: () => props.onlyVisible,
  onUnauthorized: () => emit("unauthorized"),
  onGroupMissing: () => emit("group-missing"),
});

onMounted(() => {
  void init(props.cards, props.desktopCols);
});

function openAtlas(): void {
  if (!props.serverUrl) return;
  void browser.tabs.create({ url: props.serverUrl });
}
</script>

<template>
  <div v-if="loading" class="page-view__center">
    <Spinner size="lg" />
  </div>

  <StatusBanner v-else-if="loadError" tone="error" title="读取页面失败">
    {{ loadError }}
    <template #actions>
      <AppButton variant="secondary" size="sm" @click="init(props.cards, props.desktopCols)">
        重试
      </AppButton>
    </template>
  </StatusBanner>

  <template v-else-if="unsupported">
    <StatusBanner tone="warning" title="此页面无法添加">
      仅支持 http / https 网页，浏览器内部页面与本地文件不能保存
    </StatusBanner>
    <AppButton block disabled>添加到 Atlas</AppButton>
  </template>

  <div v-else-if="success" class="success-state">
    <span class="success-state__icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="26" height="26">
        <path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" stroke-width="2.4" />
      </svg>
    </span>
    <p class="success-state__title">
      {{ success.fromMenu ? "已把该链接添加" : "已把当前页面添加" }}到「{{ success.groupName }}」
    </p>
    <p class="success-state__name">{{ success.name }}</p>

    <div class="success-state__actions">
      <AppButton :disabled="!serverUrl" @click="openAtlas">打开 Atlas</AppButton>
      <AppButton variant="secondary" @click="addAnother">再添一个</AppButton>
    </div>
  </div>

  <div v-else class="page-view">
    <PagePreview :title="pageTitle || name" :url="pageUrl" />

    <div class="field">
      <label class="field__label" for="atlas-card-url">网址</label>
      <input
        id="atlas-card-url"
        v-model="pageUrl"
        class="field__input"
        type="url"
        inputmode="url"
        spellcheck="false"
        autocomplete="off"
        placeholder="https://example.com"
      />
      <p v-if="urlInvalid" class="field__error">只支持以 http:// 或 https:// 开头的网址</p>
    </div>

    <div class="field">
      <label class="field__label" for="atlas-card-name">名称</label>
      <input
        id="atlas-card-name"
        v-model="name"
        class="field__input"
        type="text"
        maxlength="100"
        :placeholder="pageTitle"
      />
    </div>

    <div class="field">
      <label class="field__label" for="atlas-card-description">描述</label>
      <textarea
        id="atlas-card-description"
        v-model="description"
        class="field__input field__input--area"
        rows="2"
        maxlength="200"
        placeholder="可选"
      ></textarea>
    </div>

    <GroupSelect
      :model-value="groupUuid"
      :groups="groups"
      :loading="groupsLoading"
      :error="groupsError"
      :notice="groupsNotice"
      @update:model-value="emit('update:groupUuid', $event)"
    />

    <div class="preference">
      <div>
        <p class="preference__title">仅登录可见</p>
        <p class="preference__hint">关闭后匿名访客也能看到这张卡片</p>
      </div>
      <ToggleSwitch
        :model-value="onlyVisible"
        label="仅登录可见"
        @update:model-value="emit('update:onlyVisible', $event)"
      />
    </div>

    <StatusBanner v-if="duplicateNotice" tone="warning" title="该网址已存在">
      已有一张卡片使用这个网址，确认仍要添加？
      <template #actions>
        <AppButton size="sm" :loading="submitting" @click="submit(true)">仍然添加</AppButton>
      </template>
    </StatusBanner>

    <StatusBanner v-if="error" tone="error">{{ error }}</StatusBanner>

    <AppButton
      block
      :loading="submitting"
      :disabled="!groupUuid || !pageUrl.trim() || urlInvalid"
      @click="submit()"
    >
      添加到 Atlas
    </AppButton>

    <EmptyState
      v-if="!groupsLoading && groups.length === 0"
      title="暂无可用分组"
      description="请先在 Atlas 中创建分组，再回来添加卡片"
    />
  </div>
</template>

<style scoped>
.page-view {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.page-view__center {
  display: flex;
  justify-content: center;
  padding: 40px 0;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field__label {
  font-size: 12px;
  font-weight: 600;
  color: var(--atlas-muted);
}

.field__input {
  width: 100%;
  padding: 7px 9px;
  border: 1px solid var(--atlas-border);
  border-radius: var(--atlas-radius-sm);
  background: var(--atlas-input-bg);
}

.field__input:focus {
  border-color: var(--atlas-primary);
}

.field__input--area {
  resize: vertical;
  min-height: 52px;
}

.field__error {
  margin: 0;
  font-size: 11px;
  color: var(--atlas-danger);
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

.success-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 18px 8px;
  text-align: center;
}

.success-state__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: var(--atlas-success-bg);
  color: var(--atlas-success);
}

.success-state__title {
  margin: 4px 0 0;
  font-size: 14px;
  font-weight: 600;
}

.success-state__name {
  margin: 0;
  font-size: 12px;
  color: var(--atlas-muted);
  overflow-wrap: anywhere;
}

.success-state__actions {
  display: flex;
  gap: 8px;
  width: 100%;
  margin-top: 8px;
}

.success-state__actions .app-button {
  flex: 1;
  white-space: nowrap;
}
</style>
