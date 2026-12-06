<script setup lang="ts">
defineProps<{
  modelValue: boolean;
  disabled?: boolean;
  label: string;
}>();

const emit = defineEmits<{ (event: "update:modelValue", value: boolean): void }>();
</script>

<template>
  <button
    type="button"
    role="switch"
    class="toggle"
    :class="{ 'toggle--on': modelValue }"
    :aria-checked="modelValue"
    :aria-label="label"
    :disabled="disabled"
    @click="emit('update:modelValue', !modelValue)"
  >
    <span class="toggle__track" aria-hidden="true">
      <span class="toggle__thumb"></span>
    </span>
  </button>
</template>

<style scoped>
.toggle {
  padding: 0;
  border: none;
  background: none;
  line-height: 0;
}

.toggle__track {
  display: inline-flex;
  align-items: center;
  width: 38px;
  height: 22px;
  padding: 2px;
  border-radius: 999px;
  background: var(--atlas-border-strong);
  transition: background-color 0.15s ease;
}

.toggle__thumb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.28);
  transition: transform 0.15s ease;
}

.toggle--on .toggle__track {
  background: var(--atlas-primary);
}

.toggle--on .toggle__thumb {
  transform: translateX(16px);
}

.toggle:disabled {
  opacity: 0.5;
}
</style>
