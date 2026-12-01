<script setup lang="ts">
import type { CardGroup } from "../shared/types";

defineProps<{
  modelValue: string | null;
  groups: CardGroup[];
  loading?: boolean;
  error?: string | null;
  notice?: string | null;
  disabled?: boolean;
}>();

const emit = defineEmits<{ (event: "update:modelValue", value: string): void }>();
</script>

<template>
  <div class="group-select">
    <label class="group-select__label" for="atlas-group-select">目标分组</label>
    <select
      id="atlas-group-select"
      class="group-select__control"
      :value="modelValue ?? ''"
      :disabled="disabled || loading || groups.length === 0"
      @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
    >
      <option v-if="groups.length === 0" value="" disabled>暂无分组</option>
      <option v-for="group in groups" :key="group.uuid" :value="group.uuid">
        {{ group.name }}
      </option>
    </select>
    <p v-if="loading" class="group-select__hint">正在加载分组…</p>
    <p v-else-if="error" class="group-select__hint group-select__hint--error">{{ error }}</p>
    <p v-else-if="groups.length === 0" class="group-select__hint">
      请先在 Atlas 中创建一个分组
    </p>
    <p v-else-if="notice" class="group-select__hint group-select__hint--warning">{{ notice }}</p>
  </div>
</template>

<style scoped>
.group-select {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.group-select__label {
  font-size: 12px;
  font-weight: 600;
  color: var(--atlas-muted);
}

.group-select__control {
  width: 100%;
  padding: 7px 9px;
  border: 1px solid var(--atlas-border);
  border-radius: var(--atlas-radius-sm);
  background: var(--atlas-input-bg);
}

.group-select__control:disabled {
  opacity: 0.6;
}

.group-select__hint {
  margin: 0;
  font-size: 11px;
  color: var(--atlas-muted);
}

.group-select__hint--error {
  color: var(--atlas-danger);
}

.group-select__hint--warning {
  color: var(--atlas-warning);
}
</style>
