<script setup lang="ts">
import { onMounted, ref } from "vue";
import browser from "webextension-polyfill";
import AppButton from "./AppButton.vue";
import LoginForm from "./LoginForm.vue";
import StatusBanner from "./StatusBanner.vue";
import ToggleSwitch from "./ToggleSwitch.vue";
import { useExtensionConfig } from "../composables/useExtensionConfig";
import { useToast } from "../composables/useToast";
import {
  getCardWidth,
  getOnlyVisible,
  setCardWidth,
  setOnlyVisible,
} from "../services/storage";
import { describeAtlasError } from "../shared/errors";
import { DEFAULT_CARD_WIDTH, MAX_CARD_WIDTH, MIN_CARD_WIDTH } from "../shared/layout";
import { AtlasError } from "../shared/types";

const props = withDefaults(defineProps<{ surface?: "popup" | "options" }>(), {
  surface: "popup",
});

const emit = defineEmits<{
  (event: "server-changed"): void;
  (event: "session-changed"): void;
  (event: "only-visible-change", value: boolean): void;
}>();

const {
  serverUrl,
  session,
  tokenMode,
  loading,
  serverHost,
  isConfigured,
  isLoggedIn,
  accessTokenExpiresAt,
  reload,
  saveServer,
  login,
  loginWithToken,
  logout,
  reauthorize,
  testConnection,
} = useExtensionConfig();
const { show } = useToast();

const serverInput = ref("");
const saving = ref(false);
const testing = ref(false);
const serverError = ref<string | null>(null);
const testResult = ref<{ ok: boolean; message: string } | null>(null);
const authError = ref<string | null>(null);
const loginBusy = ref(false);
const logoutBusy = ref(false);
const onlyVisible = ref(false);
const cardWidth = ref(DEFAULT_CARD_WIDTH);
const widthOptions = Array.from(
  { length: MAX_CARD_WIDTH - MIN_CARD_WIDTH + 1 },
  (_, index) => MIN_CARD_WIDTH + index,
);

onMounted(async () => {
  await reload();
  serverInput.value = serverUrl.value ?? "";
  onlyVisible.value = await getOnlyVisible();
  cardWidth.value = await getCardWidth();
});

async function handleSave(): Promise<void> {
  saving.value = true;
  serverError.value = null;
  testResult.value = null;

  try {
    const origin = await saveServer(serverInput.value);
    serverInput.value = origin;
    show("服务器地址已保存", "success");
    emit("server-changed");
    emit("session-changed");
  } catch (saveError) {
    const details = describeAtlasError(saveError);
    serverError.value =
      saveError instanceof AtlasError && saveError.code === "permission"
        ? "未获得该站点的访问权限，请到浏览器扩展详情页手动授予该地址的访问权限"
        : details.message;
  } finally {
    saving.value = false;
  }
}

async function handleTest(): Promise<void> {
  testing.value = true;
  testResult.value = null;

  try {
    testResult.value = await testConnection(serverInput.value);
  } finally {
    testing.value = false;
  }
}

async function handleLogin(payload: { username: string; password: string }): Promise<void> {
  loginBusy.value = true;
  authError.value = null;

  try {
    await login(payload.username, payload.password);
    show("登录成功", "success");
    emit("session-changed");
  } catch (loginError) {
    authError.value = describeAtlasError(loginError).message;
  } finally {
    loginBusy.value = false;
  }
}

async function handleTokenLogin(token: string): Promise<void> {
  loginBusy.value = true;
  authError.value = null;

  try {
    await loginWithToken(token);
    show("扩展令牌已生效", "success");
    emit("session-changed");
  } catch (loginError) {
    authError.value = describeAtlasError(loginError).message;
  } finally {
    loginBusy.value = false;
  }
}

async function handleLogout(): Promise<void> {
  logoutBusy.value = true;
  authError.value = null;

  try {
    await logout();
    show("已退出登录", "success");
    emit("session-changed");
  } catch (logoutError) {
    authError.value = describeAtlasError(logoutError).message;
  } finally {
    logoutBusy.value = false;
  }
}

async function handleReauthorize(): Promise<void> {
  const granted = await reauthorize();
  if (granted) {
    serverError.value = null;
    show("已获得站点访问权限", "success");
    return;
  }

  serverError.value =
    "未获得站点访问权限，请到浏览器扩展详情页手动授予该地址的访问权限";
}

async function handleOnlyVisible(value: boolean): Promise<void> {
  onlyVisible.value = value;
  await setOnlyVisible(value);
  emit("only-visible-change", value);
}

async function handleCardWidth(value: number): Promise<void> {
  cardWidth.value = value;
  await setCardWidth(value);
}

function openOptions(): void {
  void browser.runtime.openOptionsPage();
}
</script>

<template>
  <div class="settings" :class="`settings--${props.surface}`">
    <section class="settings__section">
      <header class="settings__header">
        <h2 class="settings__title">服务器</h2>
        <p class="settings__description">
          填写 Atlas 地址并授予访问权限；更换地址会清除当前登录状态
        </p>
      </header>

      <label class="settings__label" for="atlas-server-url">服务器地址</label>
      <div class="settings__row">
        <input
          id="atlas-server-url"
          v-model="serverInput"
          class="settings__input"
          type="url"
          inputmode="url"
          placeholder="https://atlas.example.com"
          spellcheck="false"
          autocomplete="off"
          @keyup.enter="handleSave"
        />
        <AppButton :loading="saving" @click="handleSave">保存并授权</AppButton>
      </div>

      <div class="settings__actions">
        <AppButton variant="secondary" size="sm" :loading="testing" @click="handleTest">
          测试连接
        </AppButton>
        <AppButton variant="ghost" size="sm" :disabled="!isConfigured" @click="handleReauthorize">
          重新授权
        </AppButton>
        <span class="settings__meta">
          {{ isConfigured ? `已保存：${serverHost}` : "尚未配置服务器" }}
        </span>
      </div>

      <StatusBanner v-if="testResult" :tone="testResult.ok ? 'success' : 'error'">
        {{ testResult.message }}
      </StatusBanner>
      <StatusBanner v-if="serverError" tone="error">{{ serverError }}</StatusBanner>
    </section>

    <section class="settings__section">
      <header class="settings__header">
        <h2 class="settings__title">账号</h2>
        <p class="settings__description">
          账号密码登录，或填入 Atlas 生成的扩展令牌；令牌仅允许操作卡片
        </p>
      </header>

      <template v-if="isLoggedIn">
        <dl class="settings__facts">
          <div class="settings__fact">
            <dt>当前账号</dt>
            <dd>{{ tokenMode ? "扩展令牌" : session?.username }}</dd>
          </div>
          <div class="settings__fact">
            <dt>令牌到期</dt>
            <dd>{{ accessTokenExpiresAt }}</dd>
          </div>
        </dl>

        <StatusBanner v-if="authError" tone="error">{{ authError }}</StatusBanner>

        <div class="settings__actions">
          <AppButton variant="secondary" size="sm" :loading="logoutBusy" @click="handleLogout">
            退出登录
          </AppButton>
        </div>
      </template>

      <template v-else>
        <p v-if="!isConfigured" class="settings__meta">请先保存服务器地址再登录</p>
        <LoginForm
          v-else
          :busy="loginBusy || loading"
          :error="authError"
          @submit="handleLogin"
          @token-submit="handleTokenLogin"
        />
      </template>
    </section>

    <section class="settings__section">
      <header class="settings__header">
        <h2 class="settings__title">偏好</h2>
        <p class="settings__description">新卡片的默认可见性与宽度</p>
      </header>

      <div class="settings__preference">
        <div>
          <p class="settings__preference-title">仅登录可见</p>
          <p class="settings__preference-hint">关闭后匿名访客也能看到新添加的卡片</p>
        </div>
        <ToggleSwitch
          :model-value="onlyVisible"
          label="仅登录可见"
          @update:model-value="handleOnlyVisible"
        />
      </div>

      <div class="settings__preference">
        <div>
          <p class="settings__preference-title">卡片宽度</p>
          <p class="settings__preference-hint">新卡片占用的列数，移动端一行 4 列</p>
        </div>
        <div class="settings__segmented" role="group" aria-label="卡片宽度">
          <button
            v-for="option in widthOptions"
            :key="option"
            type="button"
            class="settings__segment"
            :class="{ 'settings__segment--active': cardWidth === option }"
            :aria-pressed="cardWidth === option"
            @click="handleCardWidth(option)"
          >
            {{ option }}
          </button>
        </div>
      </div>
    </section>

    <section class="settings__section">
      <header class="settings__header">
        <h2 class="settings__title">帮助</h2>
      </header>
      <ul class="settings__help">
        <li>提示「演示环境为只读」时，当前服务器处于演示模式，无法保存卡片。</li>
        <li>
          网络失败可能是地址错误、网络不可达或 HTTPS 证书不受信任；浏览器不会单独暴露证书错误。
        </li>
        <li>提示权限缺失时，到浏览器扩展详情页允许访问该站点，或点击「重新授权」。</li>
      </ul>

      <AppButton v-if="props.surface === 'popup'" variant="ghost" size="sm" @click="openOptions">
        打开完整设置页
      </AppButton>
    </section>
  </div>
</template>

<style scoped>
.settings {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.settings__section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--atlas-border);
  border-radius: var(--atlas-radius);
  background: var(--atlas-surface);
}

.settings--options .settings__section {
  padding: 18px 20px;
}

.settings__header {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.settings__title {
  margin: 0;
  font-size: 14px;
}

.settings--options .settings__title {
  font-size: 16px;
}

.settings__description {
  margin: 0;
  font-size: 12px;
  color: var(--atlas-muted);
}

.settings__label {
  font-size: 12px;
  font-weight: 600;
  color: var(--atlas-muted);
}

.settings__row {
  display: flex;
  gap: 8px;
  align-items: stretch;
}

.settings__row .app-button {
  flex: none;
}

.settings__input {
  flex: 1;
  min-width: 0;
  padding: 7px 9px;
  border: 1px solid var(--atlas-border);
  border-radius: var(--atlas-radius-sm);
  background: var(--atlas-input-bg);
}

.settings__input:focus {
  border-color: var(--atlas-primary);
}

.settings__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.settings__meta {
  font-size: 11px;
  color: var(--atlas-muted);
  overflow-wrap: anywhere;
}

.settings__facts {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
}

.settings__fact {
  display: flex;
  gap: 8px;
  justify-content: space-between;
  font-size: 12px;
}

.settings__fact dt {
  color: var(--atlas-muted);
}

.settings__fact dd {
  margin: 0;
  font-weight: 600;
}

.settings__preference {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.settings__preference-title {
  margin: 0;
  font-size: 13px;
}

.settings__preference-hint {
  margin: 2px 0 0;
  font-size: 11px;
  color: var(--atlas-muted);
}

.settings__segmented {
  display: inline-flex;
  flex: none;
  padding: 2px;
  border-radius: var(--atlas-radius-sm);
  background: var(--atlas-surface-muted);
}

.settings__segment {
  min-width: 28px;
  padding: 4px 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--atlas-muted);
  font-size: 12px;
  font-weight: 500;
}

.settings__segment:hover {
  color: var(--atlas-fg);
}

.settings__segment--active {
  background: var(--atlas-surface);
  color: var(--atlas-fg);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}

.settings__help {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin: 0;
  padding-left: 18px;
  font-size: 12px;
  color: var(--atlas-muted);
}

@media (max-width: 520px) {
  .settings__row {
    flex-direction: column;
  }
}
</style>
