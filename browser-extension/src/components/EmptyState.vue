<script setup lang="ts">
defineProps<{
  title: string;
  description?: string;
}>();
</script>

<template>
  <div class="empty">
    <slot name="icon" />
    <p class="empty__title">{{ title }}</p>
    <p v-if="description" class="empty__description">{{ description }}</p>
    <div v-if="$slots.default" class="empty__actions"><slot /></div>
  </div>
</template>

<style scoped>
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 28px 16px;
  text-align: center;
  color: var(--atlas-muted);
}

.empty__title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--atlas-fg);
}

.empty__description {
  margin: 0;
  max-width: 280px;
  font-size: 12px;
}

.empty__actions {
  margin-top: 6px;
}
</style>
