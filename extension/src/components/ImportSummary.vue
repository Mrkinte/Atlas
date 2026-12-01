<script setup lang="ts">
import AppButton from "./AppButton.vue";
import type { ImportFailure, ImportSummary } from "../composables/useBookmarkImport";

const props = defineProps<{
  summary: ImportSummary;
  failures: ImportFailure[];
}>();

const emit = defineEmits<{ (event: "retry"): void }>();

function unprocessedCount(summary: ImportSummary): number {
  return Math.max(0, summary.total - summary.success - summary.skipped - summary.failed);
}
</script>

<template>
  <section class="import-summary" aria-live="polite">
    <h3 class="import-summary__title">
      {{ summary.cancelled ? "导入已取消" : "导入完成" }}
    </h3>
    <div class="import-summary__stats">
      <div class="import-summary__stat">
        <span class="import-summary__value">{{ summary.success }}</span>
        <span class="import-summary__label">成功</span>
      </div>
      <div class="import-summary__stat">
        <span class="import-summary__value">{{ summary.skipped }}</span>
        <span class="import-summary__label">跳过</span>
      </div>
      <div class="import-summary__stat">
        <span class="import-summary__value">{{ summary.failed }}</span>
        <span class="import-summary__label">失败</span>
      </div>
      <div v-if="summary.cancelled" class="import-summary__stat">
        <span class="import-summary__value">{{ unprocessedCount(props.summary) }}</span>
        <span class="import-summary__label">未处理</span>
      </div>
    </div>

    <ul v-if="failures.length" class="import-summary__failures">
      <li v-for="failure in failures" :key="failure.id" class="import-summary__failure">
        <span class="import-summary__failure-title">{{ failure.title }}</span>
        <span class="import-summary__failure-message">{{ failure.message }}</span>
      </li>
    </ul>

    <AppButton v-if="failures.length" variant="secondary" size="sm" @click="emit('retry')">
      再次导入失败项
    </AppButton>
  </section>
</template>

<style scoped>
.import-summary {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--atlas-border);
  border-radius: var(--atlas-radius);
  background: var(--atlas-surface);
}

.import-summary__title {
  margin: 0;
  font-size: 13px;
}

.import-summary__stats {
  display: flex;
  gap: 8px;
}

.import-summary__stat {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  padding: 6px;
  border-radius: var(--atlas-radius-sm);
  background: var(--atlas-surface-muted);
}

.import-summary__value {
  font-size: 15px;
  font-weight: 600;
}

.import-summary__label {
  font-size: 10px;
  color: var(--atlas-muted);
}

.import-summary__failures {
  max-height: 120px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.import-summary__failure {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 5px 0;
  border-bottom: 1px solid var(--atlas-border);
  font-size: 11px;
}

.import-summary__failure:last-child {
  border-bottom: none;
}

.import-summary__failure-title {
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.import-summary__failure-message {
  color: var(--atlas-danger);
}
</style>
