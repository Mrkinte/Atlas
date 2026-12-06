<script setup lang="ts">
withDefaults(defineProps<{ size?: "sm" | "md" | "lg" }>(), { size: "md" });
</script>

<template>
  <span class="spinner" :class="`spinner--${size}`" role="status" aria-label="加载中"></span>
</template>

<style scoped>
.spinner {
  display: inline-block;
  flex: none;
  border-radius: 50%;
  border: 2px solid currentColor;
  border-right-color: transparent;
  animation: atlas-spin 0.7s linear infinite;
  opacity: 0.85;
}

.spinner--sm {
  width: 12px;
  height: 12px;
}

.spinner--md {
  width: 18px;
  height: 18px;
}

.spinner--lg {
  width: 26px;
  height: 26px;
  border-width: 3px;
}

@keyframes atlas-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
