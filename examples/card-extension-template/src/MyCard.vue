<script lang="ts" setup>
import { NCard, NFlex, NText, useThemeVars } from "naive-ui";

withDefaults(defineProps<{ text?: string }>(), {
  text: "Hello Atlas",
});

const themeVars = useThemeVars();
</script>

<template>
  <n-card class="template-card" :bordered="false" size="small">
    <n-flex vertical :size="4">
      <n-text strong>{{ text }}</n-text>
      <n-text :style="{ color: themeVars.textColor3, fontSize: '12px' }">
        扩展卡片 · 跟随站点主题
      </n-text>
    </n-flex>
  </n-card>
</template>

<style scoped>
.template-card {
  height: 100%;
}
</style>
