<script setup lang="ts">
import type { PopupView } from "../popup/view";

defineProps<{ modelValue: PopupView }>();
const emit = defineEmits<{ (event: "update:modelValue", value: PopupView): void }>();

const tabs: Array<{ value: PopupView; label: string }> = [
  { value: "page", label: "当前页面" },
  { value: "bookmarks", label: "书签" },
  { value: "settings", label: "设置" },
];
</script>

<template>
  <div class="nav-tabs" role="tablist" aria-label="Atlas 视图">
    <button
      v-for="tab in tabs"
      :key="tab.value"
      type="button"
      role="tab"
      class="nav-tabs__tab"
      :class="{ 'nav-tabs__tab--active': modelValue === tab.value }"
      :aria-selected="modelValue === tab.value"
      @click="emit('update:modelValue', tab.value)"
    >
      {{ tab.label }}
    </button>
  </div>
</template>

<style scoped>
.nav-tabs {
  display: flex;
  gap: 2px;
  padding: 3px;
  border-radius: var(--atlas-radius-sm);
  background: var(--atlas-surface-muted);
}

.nav-tabs__tab {
  flex: 1;
  padding: 5px 8px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--atlas-muted);
  font-size: 12px;
  font-weight: 500;
}

.nav-tabs__tab:hover {
  color: var(--atlas-fg);
}

.nav-tabs__tab--active {
  background: var(--atlas-surface);
  color: var(--atlas-fg);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}
</style>
