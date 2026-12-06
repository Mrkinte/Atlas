<script lang="ts" setup>
import { reactive, ref } from "vue";
import {
  NCheckbox,
  NFlex,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NText,
} from "naive-ui";
import type { GitHubCardConfig } from "./types";
import { isValidRepo, normalizeRepo } from "./github";

const props = withDefaults(defineProps<Partial<GitHubCardConfig>>(), {
  repo: "Mrkinte/Atlas",
  title: "",
  showStats: true,
  showLatestCommit: true,
  refreshMinutes: 10,
});

const form = reactive({
  repo: normalizeRepo(props.repo ?? ""),
  title: props.title ?? "",
  showStats: props.showStats,
  showLatestCommit: props.showLatestCommit,
  refreshMinutes: props.refreshMinutes,
});

const error = ref("");

function validate() {
  const repo = normalizeRepo(form.repo);
  if (!repo) {
    error.value = "请填写仓库地址";
    return Promise.resolve(false);
  }

  if (!isValidRepo(repo)) {
    error.value = "格式应为 owner/repo，例如 Mrkinte/Atlas";
    return Promise.resolve(false);
  }

  form.repo = repo;
  error.value = "";
  return Promise.resolve(true);
}

function getConfig() {
  return {
    repo: normalizeRepo(form.repo),
    title: form.title.trim(),
    showStats: form.showStats,
    showLatestCommit: form.showLatestCommit,
    refreshMinutes: Math.min(Math.max(Math.round(form.refreshMinutes ?? 10), 5), 60),
  };
}

defineExpose({ validate, getConfig });
</script>

<template>
  <n-form :model="form" label-placement="top" @submit.prevent>
    <n-form-item
      :feedback="error || undefined"
      :validation-status="error ? 'error' : undefined"
      label="仓库"
    >
      <n-input
        v-model:value="form.repo"
        clearable
        placeholder="owner/repo 或 https://github.com/owner/repo"
      />
    </n-form-item>

    <n-form-item label="标题">
      <n-input v-model:value="form.title" clearable placeholder="留空则显示仓库名" />
    </n-form-item>

    <n-form-item label="展示内容">
      <n-flex :size="24">
        <n-checkbox v-model:checked="form.showStats">Star / Fork / Issue</n-checkbox>
        <n-checkbox v-model:checked="form.showLatestCommit">最新提交</n-checkbox>
      </n-flex>
    </n-form-item>

    <n-form-item label="刷新间隔（分钟）">
      <n-input-number v-model:value="form.refreshMinutes" :max="60" :min="5" :step="5" />
    </n-form-item>

    <n-text depth="3" style="font-size: 12px">
      公共接口未认证时每 IP 每小时限 60 次，建议不低于 10 分钟
    </n-text>
  </n-form>
</template>
