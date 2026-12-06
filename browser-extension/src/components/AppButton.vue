<script setup lang="ts">
import Spinner from "./Spinner.vue";

withDefaults(
  defineProps<{
    variant?: "primary" | "secondary" | "ghost" | "danger";
    size?: "sm" | "md";
    type?: "button" | "submit";
    disabled?: boolean;
    loading?: boolean;
    block?: boolean;
  }>(),
  {
    variant: "primary",
    size: "md",
    type: "button",
    disabled: false,
    loading: false,
    block: false,
  },
);
</script>

<template>
  <button
    :type="type"
    class="app-button"
    :class="[
      `app-button--${variant}`,
      `app-button--${size}`,
      { 'app-button--block': block },
    ]"
    :disabled="disabled || loading"
  >
    <Spinner v-if="loading" size="sm" />
    <slot />
  </button>
</template>

<style scoped>
.app-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 14px;
  border: 1px solid transparent;
  border-radius: var(--atlas-radius-sm);
  background: var(--atlas-primary);
  color: var(--atlas-primary-contrast);
  font-weight: 500;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease,
    opacity 0.15s ease;
}

.app-button--sm {
  padding: 5px 10px;
  font-size: 12px;
}

.app-button--block {
  width: 100%;
}

.app-button--primary:hover:not(:disabled) {
  filter: brightness(0.94);
}

.app-button--secondary {
  background: var(--atlas-surface);
  border-color: var(--atlas-border-strong);
  color: var(--atlas-fg);
}

.app-button--secondary:hover:not(:disabled) {
  background: var(--atlas-surface-muted);
}

.app-button--ghost {
  background: transparent;
  color: var(--atlas-muted);
}

.app-button--ghost:hover:not(:disabled) {
  background: var(--atlas-surface-muted);
  color: var(--atlas-fg);
}

.app-button--danger {
  background: var(--atlas-danger);
  color: #ffffff;
}

.app-button--danger:hover:not(:disabled) {
  filter: brightness(0.94);
}

.app-button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
