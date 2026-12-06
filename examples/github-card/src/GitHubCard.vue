<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { NButton, NCard, NSkeleton, NTag, NText, useThemeVars } from "naive-ui";
import type { GitHubCardConfig, GitHubSnapshot } from "./types";
import { fetchSnapshot, isValidRepo, normalizeRepo, readCache } from "./github";

const props = withDefaults(defineProps<Partial<GitHubCardConfig>>(), {
  repo: "Mrkinte/Atlas",
  title: "",
  showStats: true,
  showLatestCommit: true,
  refreshMinutes: 10,
});

const themeVars = useThemeVars();

const snapshot = ref<GitHubSnapshot | null>(null);
const loading = ref(false);
const error = ref("");

const repo = computed(() => normalizeRepo(props.repo));
const repoLabel = computed(() => props.title?.trim() || snapshot.value?.fullName || repo.value);
const repoUrl = computed(() => snapshot.value?.url || `https://github.com/${repo.value}`);

const intervalMs = computed(
  () => Math.min(Math.max(props.refreshMinutes, 5), 60) * 60 * 1000,
);

let refreshTimer: ReturnType<typeof setTimeout> | undefined;
let mountTimer: ReturnType<typeof setTimeout> | undefined;
let requestId = 0;

function scheduleNext() {
  window.clearTimeout(refreshTimer);
  if (document.hidden) return;
  refreshTimer = window.setTimeout(() => void load(false), intervalMs.value);
}

async function load(force: boolean) {
  if (!isValidRepo(repo.value)) {
    snapshot.value = null;
    error.value = "请填写 owner/repo 格式的仓库地址";
    loading.value = false;
    return;
  }

  if (!force) {
    const cached = readCache(repo.value);
    // 缓存可能来自关闭最新提交之前，缺少提交数据时仍要重新拉取
    const missingCommit = props.showLatestCommit && !cached?.snapshot.latestCommit;
    if (cached && !missingCommit && Date.now() - cached.savedAt < intervalMs.value) {
      snapshot.value = cached.snapshot;
      error.value = "";
      loading.value = false;
      scheduleNext();
      return;
    }
  }

  const current = ++requestId;
  loading.value = true;
  error.value = "";

  try {
    const data = await fetchSnapshot(repo.value, props.showLatestCommit);
    if (current !== requestId) return;
    snapshot.value = data;
  } catch (err) {
    if (current !== requestId) return;
    error.value = err instanceof Error ? err.message : "加载失败";
  } finally {
    if (current === requestId) {
      loading.value = false;
      scheduleNext();
    }
  }
}

function handleVisibility() {
  if (document.hidden) {
    window.clearTimeout(refreshTimer);
    return;
  }
  void load(false);
}

function formatCount(value: number): string {
  return new Intl.NumberFormat("zh-CN", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

function formatRelative(value: string): string {
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return "";

  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const diff = Date.now() - time;

  if (diff < minute) return "刚刚";
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
  if (diff < 30 * day) return `${Math.floor(diff / day)} 天前`;
  return new Date(time).toLocaleDateString("zh-CN");
}

onMounted(() => {
  const cached = readCache(repo.value);
  if (cached) snapshot.value = cached.snapshot;

  document.addEventListener("visibilitychange", handleVisibility);
  // 快速开关卡片选择器时不触发请求
  mountTimer = window.setTimeout(() => void load(false), 250);
});

onUnmounted(() => {
  window.clearTimeout(refreshTimer);
  window.clearTimeout(mountTimer);
  document.removeEventListener("visibilitychange", handleVisibility);
  requestId += 1;
});

watch([repo, intervalMs, () => props.showLatestCommit], () => {
  window.clearTimeout(refreshTimer);
  snapshot.value = readCache(repo.value)?.snapshot ?? null;
  error.value = "";
  void load(true);
});
</script>

<template>
  <n-card class="gh-card" :bordered="false" size="small" content-style="height: 100%;">
    <div class="gh-card__body">
      <div class="gh-card__head">
        <a
          class="gh-card__repo"
          :href="repoUrl"
          :title="repo"
          rel="noopener noreferrer"
          target="_blank"
        >
          {{ repoLabel }}
        </a>
        <n-tag v-if="snapshot?.language" :bordered="false" size="small">
          {{ snapshot.language }}
        </n-tag>
      </div>

      <n-text v-if="snapshot?.description" class="gh-card__desc" depth="3">
        {{ snapshot.description }}
      </n-text>

      <template v-if="snapshot">
        <div v-if="showStats" class="gh-card__stats">
          <span class="gh-card__stat" title="Star 数">
            <svg aria-hidden="true" viewBox="0 0 16 16">
              <path
                d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.75.75 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"
              />
            </svg>
            {{ formatCount(snapshot.stars) }}
          </span>
          <span class="gh-card__stat" title="Fork 数">
            <svg aria-hidden="true" viewBox="0 0 16 16">
              <path
                d="M5 5.372v.878c0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75v-.878a2.25 2.25 0 1 1 1.5 0v.878a2.25 2.25 0 0 1-2.25 2.25h-1.5v2.128a2.251 2.251 0 1 1-1.5 0V8.5h-1.5A2.25 2.25 0 0 1 3.5 6.25v-.878a2.25 2.25 0 1 1 1.5 0ZM5 3.25a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Zm6.75.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm-3 8.75a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Z"
              />
            </svg>
            {{ formatCount(snapshot.forks) }}
          </span>
          <span class="gh-card__stat" title="开放的 Issue 与 PR 数">
            <svg aria-hidden="true" viewBox="0 0 16 16">
              <path
                d="M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm0-9a8 8 0 1 1 0 16A8 8 0 0 1 8 .5Zm0 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z"
              />
            </svg>
            {{ formatCount(snapshot.openIssues) }}
          </span>
        </div>

        <div
          v-if="showLatestCommit && snapshot.latestCommit"
          class="gh-card__commit"
          :style="{ borderTopColor: themeVars.borderColor }"
        >
          <svg aria-hidden="true" class="gh-card__commit-icon" viewBox="0 0 16 16">
            <path
              d="M10.5 7.75a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm1.43.75a4.002 4.002 0 0 1-7.86 0H.75a.75.75 0 0 1 0-1.5h3.32a4.001 4.001 0 0 1 7.86 0h3.32a.75.75 0 0 1 0 1.5Z"
            />
          </svg>
          <div class="gh-card__commit-main">
            <a
              class="gh-card__message"
              :href="snapshot.latestCommit.url"
              :title="snapshot.latestCommit.message"
              rel="noopener noreferrer"
              target="_blank"
            >
              {{ snapshot.latestCommit.message }}
            </a>
            <n-text class="gh-card__meta" depth="3">
              {{ snapshot.latestCommit.author }} · {{ formatRelative(snapshot.latestCommit.date) }}
            </n-text>
          </div>
        </div>
      </template>

      <div v-else-if="loading" class="gh-card__skeleton">
        <n-skeleton text :repeat="2" />
        <n-skeleton text style="width: 60%" />
      </div>

      <div class="gh-card__footer">
        <n-text v-if="error" :type="snapshot ? 'warning' : 'error'" class="gh-card__error">
          {{ snapshot ? `更新失败，显示缓存：${error}` : error }}
        </n-text>
        <n-button v-if="error && !loading" size="tiny" text @click="load(true)">重试</n-button>
      </div>
    </div>
  </n-card>
</template>

<style scoped>
.gh-card {
  height: 100%;
}

.gh-card__body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.gh-card__head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.gh-card__repo {
  overflow: hidden;
  color: inherit;
  font-size: 15px;
  font-weight: 600;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gh-card__repo:hover {
  text-decoration: underline;
}

.gh-card__desc {
  display: -webkit-box;
  overflow: hidden;
  font-size: 12px;
  line-height: 1.5;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.gh-card__stats {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 12px;
  opacity: 0.75;
}

.gh-card__stat {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.gh-card__stat svg {
  width: 14px;
  height: 14px;
  fill: currentColor;
}

.gh-card__commit {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: auto;
  padding-top: 8px;
  border-top: 1px solid transparent;
  min-width: 0;
}

.gh-card__commit-icon {
  flex: none;
  width: 14px;
  height: 14px;
  margin-top: 2px;
  fill: currentColor;
  opacity: 0.6;
}

.gh-card__commit-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.gh-card__message {
  overflow: hidden;
  color: inherit;
  font-size: 12px;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gh-card__message:hover {
  text-decoration: underline;
}

.gh-card__meta {
  font-size: 11px;
}

.gh-card__skeleton {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gh-card__footer {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: auto;
  min-height: 20px;
}

.gh-card__error {
  font-size: 11px;
  line-height: 1.4;
}
</style>
