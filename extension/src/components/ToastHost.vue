<script setup lang="ts">
import { useToast } from "../composables/useToast";

const { items, dismiss } = useToast();
</script>

<template>
  <Teleport to="body">
    <div class="toast-host" aria-live="polite">
      <div
        v-for="item in items"
        :key="item.id"
        class="toast"
        :class="`toast--${item.tone}`"
      >
        <span class="toast__message">{{ item.message }}</span>
        <button
          type="button"
          class="toast__close"
          aria-label="关闭提示"
          @click="dismiss(item.id)"
        >
          ×
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-host {
  position: fixed;
  right: 12px;
  bottom: 12px;
  left: 12px;
  z-index: 50;
  display: flex;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 12px;
  border: 1px solid var(--atlas-border);
  border-radius: var(--atlas-radius);
  background: var(--atlas-surface);
  box-shadow: var(--atlas-shadow);
  font-size: 12px;
  pointer-events: auto;
}

.toast__message {
  flex: 1;
  overflow-wrap: anywhere;
}

.toast--success {
  border-color: color-mix(in srgb, var(--atlas-success) 40%, transparent);
  color: var(--atlas-success);
}

.toast--error {
  border-color: color-mix(in srgb, var(--atlas-danger) 40%, transparent);
  color: var(--atlas-danger);
}

.toast__close {
  padding: 0 2px;
  border: none;
  background: none;
  color: var(--atlas-muted);
  font-size: 16px;
  line-height: 1;
}
</style>
