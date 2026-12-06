<script lang="ts" setup>
import { reactive } from "vue";
import { NForm, NFormItem, NInput } from "naive-ui";

const props = defineProps<{ text?: string }>();

const form = reactive({
  text: props.text ?? "Hello Atlas",
});

function validate() {
  return Promise.resolve(true);
}

function getConfig() {
  return { ...form };
}

defineExpose({ validate, getConfig });
</script>

<template>
  <n-form :model="form" label-placement="top">
    <n-form-item label="文字">
      <n-input v-model:value="form.text" placeholder="输入卡片文字" />
    </n-form-item>
  </n-form>
</template>
