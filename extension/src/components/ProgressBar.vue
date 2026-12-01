<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    value: number;
    label?: string;
  }>(),
  { label: "" },
);

const clamped = computed(() => Math.min(100, Math.max(0, Math.round(props.value))));
</script>

<template>
  <div
    class="progress"
    role="progressbar"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="clamped"
    :aria-label="label || '导入进度'"
  >
    <div class="progress__fill" :style="{ width: `${clamped}%` }"></div>
  </div>
</template>

<style scoped>
.progress {
  width: 100%;
  height: 6px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--atlas-surface-muted);
}

.progress__fill {
  height: 100%;
  border-radius: inherit;
  background: var(--atlas-primary);
  transition: width 0.2s ease;
}
</style>
