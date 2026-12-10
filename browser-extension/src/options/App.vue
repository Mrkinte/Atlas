<script setup lang="ts">
import { onMounted } from "vue";
import SettingsPanel from "../components/SettingsPanel.vue";
import ToastHost from "../components/ToastHost.vue";
import { useTheme } from "../composables/useTheme";
import { loadSession } from "../services/authSession";
import { loadSettings } from "../services/settings";
import { getExtensionToken } from "../services/storage";

const { applyPrimaryColor } = useTheme();

async function applyThemeFromSettings(): Promise<void> {
  const [session, token] = await Promise.all([loadSession(), getExtensionToken()]);
  if (!session && !token) {
    applyPrimaryColor(null);
    return;
  }

  try {
    const settings = await loadSettings();
    applyPrimaryColor(settings.primaryColor ?? null);
  } catch {
    applyPrimaryColor(null);
  }
}

onMounted(() => {
  void applyThemeFromSettings();
});
</script>

<template>
  <main class="options">
    <header class="options__header">
      <svg class="options__mark" viewBox="0 0 1024 1024" aria-hidden="true">
        <path
          d="M512 1022.4v-104.7a404.1 404.1 0 0 0 343.3-189.4l88.5 55.8A508.2 508.2 0 0 1 512 1022.4z"
          fill="#BAD4EA"
        />
        <path
          d="M512 1022.4a510.2 510.2 0 1 1 431.8-238.2l-88.5-55.9A405.8 405.8 0 1 0 512 917.7z"
          fill="var(--atlas-primary)"
        />
      </svg>
      <div>
        <h1 class="options__title">Atlas 扩展设置</h1>
        <p class="options__subtitle">配置服务器、账号与默认偏好，设置会与弹窗共享</p>
      </div>
    </header>

    <SettingsPanel surface="options" @session-changed="applyThemeFromSettings" />

    <footer class="options__footer">Atlas 快速添加</footer>

    <ToastHost />
  </main>
</template>

<style scoped>
.options {
  max-width: 720px;
  margin: 0 auto;
  padding: 32px 24px 40px;
}

.options__header {
  display: flex;
  gap: 14px;
  align-items: center;
  margin-bottom: 20px;
}

.options__mark {
  width: 40px;
  height: 40px;
  flex: none;
}

.options__title {
  margin: 0;
  font-size: 22px;
}

.options__subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--atlas-muted);
}

.options__footer {
  margin-top: 20px;
  font-size: 11px;
  color: var(--atlas-muted);
  text-align: center;
}

@media (max-width: 480px) {
  .options {
    padding: 20px 14px 28px;
  }

  .options__title {
    font-size: 18px;
  }
}
</style>
