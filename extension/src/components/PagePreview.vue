<script setup lang="ts">
import { computed } from "vue";
import LetterAvatar from "./LetterAvatar.vue";
import { hostnameOf } from "../shared/url";

const props = defineProps<{
  title: string;
  url: string;
}>();

const host = computed(() => hostnameOf(props.url));
</script>

<template>
  <div class="page-preview">
    <LetterAvatar :name="title || host" :seed="host" :size="40" />
    <div class="page-preview__text">
      <p class="page-preview__title">{{ title }}</p>
      <p class="page-preview__host">{{ host }}</p>
    </div>
  </div>
</template>

<style scoped>
.page-preview {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 10px;
  border: 1px solid var(--atlas-border);
  border-radius: var(--atlas-radius);
  background: var(--atlas-surface);
}

.page-preview__text {
  min-width: 0;
}

.page-preview__title {
  margin: 0;
  overflow: hidden;
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.page-preview__host {
  margin: 2px 0 0;
  overflow: hidden;
  font-size: 11px;
  color: var(--atlas-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
