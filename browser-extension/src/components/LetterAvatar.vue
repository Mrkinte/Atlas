<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    name: string;
    seed?: string;
    size?: number;
  }>(),
  { seed: "", size: 36 },
);

const letter = computed(() => {
  const trimmed = props.name.trim();
  if (!trimmed) return "?";
  return [...trimmed][0].toUpperCase();
});

const hue = computed(() => {
  const source = props.seed || props.name || "?";
  let hash = 0;
  for (const char of source) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  }
  return hash % 360;
});

const style = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  borderRadius: `${Math.round(props.size / 4)}px`,
  fontSize: `${Math.round(props.size * 0.42)}px`,
  background: `hsl(${hue.value} 58% 90%)`,
  color: `hsl(${hue.value} 45% 26%)`,
}));
</script>

<template>
  <span class="avatar" :style="style" aria-hidden="true">{{ letter }}</span>
</template>

<style scoped>
.avatar {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  user-select: none;
}
</style>
