<script setup lang="ts">
withDefaults(
  defineProps<{
    tone?: "info" | "success" | "warning" | "error";
    title?: string;
  }>(),
  { tone: "info" },
);
</script>

<template>
  <div class="banner" :class="`banner--${tone}`" role="status">
    <div class="banner__body">
      <strong v-if="title" class="banner__title">{{ title }}</strong>
      <div class="banner__text"><slot /></div>
    </div>
    <div v-if="$slots.actions" class="banner__actions"><slot name="actions" /></div>
  </div>
</template>

<style scoped>
.banner {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: var(--atlas-radius-sm);
  font-size: 12px;
  line-height: 1.45;
}

.banner__body {
  flex: 1;
  min-width: 0;
}

.banner__title {
  display: block;
  margin-bottom: 2px;
  font-size: 12px;
}

.banner__text {
  overflow-wrap: anywhere;
}

.banner__actions {
  display: flex;
  flex: none;
  gap: 6px;
  align-items: center;
}

.banner--info {
  background: var(--atlas-info-bg);
  border-color: color-mix(in srgb, var(--atlas-info) 24%, transparent);
  color: var(--atlas-info);
}

.banner--success {
  background: var(--atlas-success-bg);
  border-color: color-mix(in srgb, var(--atlas-success) 24%, transparent);
  color: var(--atlas-success);
}

.banner--warning {
  background: var(--atlas-warning-bg);
  border-color: color-mix(in srgb, var(--atlas-warning) 28%, transparent);
  color: var(--atlas-warning);
}

.banner--error {
  background: var(--atlas-danger-bg);
  border-color: color-mix(in srgb, var(--atlas-danger) 28%, transparent);
  color: var(--atlas-danger);
}
</style>
