<script lang="ts" setup>
import { onMounted, ref } from "vue";
import { useAppMessage } from "@/composables/useAppMessage.ts";
import { extractErrorMessage } from "@/apis/errors.ts";
import {
  type CardExtensionInfo,
  installCardExtension,
  listCardExtensions,
  uninstallCardExtension,
} from "@/apis/modules/extensions.ts";
import { getCardPlugin } from "@/cards/registry.ts";
import { reloadExtensionCards, unloadExtensionCard } from "@/cards/extensionLoader.ts";

/** 与后端 CardExtensionLimits.MaxArchiveBytes 保持一致 */
const EXTENSION_MAX_SIZE = 20 * 1024 * 1024;

const message = useAppMessage();
const extensions = ref<CardExtensionInfo[]>([]);
const loading = ref(false);
const installing = ref(false);
const removing = ref<string | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);

async function refresh() {
  loading.value = true;
  try {
    const { data, error, response } = await listCardExtensions();
    if (!response.ok) {
      message.error(extractErrorMessage(error, "读取卡片扩展失败", response.status));
      return;
    }
    extensions.value = data ?? [];
  } finally {
    loading.value = false;
  }
}

function handlePickFile() {
  if (installing.value) return;
  fileInputRef.value?.click();
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;

  if (!file.name.toLowerCase().endsWith(".zip")) {
    message.error("请选择 ZIP 扩展包");
    return;
  }
  if (file.size > EXTENSION_MAX_SIZE) {
    message.error("扩展包不能超过 20 MB");
    return;
  }

  installing.value = true;
  try {
    const { data, error, response } = await installCardExtension(file);
    if (!response.ok || !data) {
      message.error(extractErrorMessage(error, "安装卡片扩展失败", response.status));
      return;
    }

    await refresh();
    await reloadExtensionCards();

    if (!getCardPlugin(data.name)) {
      message.warning(`${data.label} 已安装，但入口脚本加载失败`);
      return;
    }

    message.success(`${data.label} 已安装`);
  } finally {
    installing.value = false;
  }
}

async function handleRemove(info: CardExtensionInfo) {
  if (removing.value) return;

  removing.value = info.name;
  try {
    const { error, response } = await uninstallCardExtension(info.name);
    if (!response.ok) {
      message.error(extractErrorMessage(error, "卸载卡片扩展失败", response.status));
      return;
    }

    unloadExtensionCard(info.name);
    await refresh();
    message.success(`${info.label || info.name} 已卸载`);
  } finally {
    removing.value = null;
  }
}

onMounted(() => {
  void refresh();
});
</script>

<template>
  <h2 class="settings__heading">卡片扩展</h2>

  <n-card size="small">
    <div class="settings__row">
      <div class="settings__row-main">
        <div class="settings__row-label">安装扩展</div>
        <div class="settings__row-desc">ZIP 根目录需包含 card.json 与入口脚本</div>
      </div>
      <div class="settings__row-control">
        <n-button :loading="installing" @click="handlePickFile">导入</n-button>
      </div>
    </div>

    <input
      ref="fileInputRef"
      accept=".zip,application/zip"
      hidden
      type="file"
      @change="handleFileChange"
    />

    <n-divider class="settings__divider" />

    <n-spin :show="loading">
      <div v-if="extensions.length" class="extension-list">
        <div
          v-for="extension in extensions"
          :key="extension.name"
          class="settings__row extension-item"
        >
          <div class="settings__row-main">
            <div class="settings__row-label">
              {{ extension.label }}
              <n-tag :bordered="false" size="small">{{ extension.version }}</n-tag>
            </div>
            <div class="settings__row-desc">
              {{ extension.name }}<template v-if="extension.author"> · {{ extension.author }}</template>
            </div>
            <div v-if="extension.description" class="settings__row-desc">
              {{ extension.description }}
            </div>
          </div>
          <div class="settings__row-control">
            <n-popconfirm @positive-click="handleRemove(extension)">
              <template #trigger>
                <n-button
                  :disabled="removing !== null"
                  :loading="removing === extension.name"
                  secondary
                  size="small"
                  type="error"
                >
                  卸载
                </n-button>
              </template>
              卸载后，首页中已添加的该卡片会隐藏
            </n-popconfirm>
          </div>
        </div>
      </div>

      <n-empty v-else description="尚未安装卡片扩展" />
    </n-spin>
  </n-card>

  <n-alert :bordered="false" class="extension-note" type="info">
    获取更多卡片扩展，请前往
    <n-a href="https://mrkinte.github.io/Atlas-Docs/docs/features/card-extensions.html" target="_blank">
      https://mrkinte.github.io/Atlas-Docs/docs/features/extension-cards.html
    </n-a>
    下载。
  </n-alert>
</template>

<style scoped>
.extension-list {
  display: flex;
  flex-direction: column;
}

.extension-item + .extension-item {
  border-top: 1px solid var(--n-border-color);
}

.extension-note {
  margin-top: 16px;
}
</style>
