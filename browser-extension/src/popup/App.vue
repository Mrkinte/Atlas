<script setup lang="ts">
import { onMounted, ref } from "vue";
import browser from "webextension-polyfill";
import AppButton from "../components/AppButton.vue";
import LoginForm from "../components/LoginForm.vue";
import NavTabs from "../components/NavTabs.vue";
import SettingsPanel from "../components/SettingsPanel.vue";
import Spinner from "../components/Spinner.vue";
import StatusBanner from "../components/StatusBanner.vue";
import ToastHost from "../components/ToastHost.vue";
import { useCardGroups } from "../composables/useCardGroups";
import { useExtensionConfig } from "../composables/useExtensionConfig";
import { useTheme } from "../composables/useTheme";
import { useToast } from "../composables/useToast";
import { listCards } from "../services/cards";
import { loadSettings } from "../services/settings";
import { getOnlyVisible, setOnlyVisible } from "../services/storage";
import { describeAtlasError } from "../shared/errors";
import { DEFAULT_DESKTOP_COLS } from "../shared/layout";
import { AtlasError, type Card } from "../shared/types";
import BookmarksView from "./BookmarksView.vue";
import CurrentPageView from "./CurrentPageView.vue";
import type { PopupView } from "./view";

const activeView = ref<PopupView>("page");
const {
  serverUrl,
  session,
  loading,
  serverHost,
  isConfigured,
  isLoggedIn,
  reload: reloadConfig,
  saveServer,
  login,
  loginWithToken,
  clearSessionState,
} = useExtensionConfig();
const {
  groups,
  selectedUuid,
  loading: groupsLoading,
  error: groupsError,
  notice: groupsNotice,
  load: loadGroups,
  select: selectGroup,
  refreshAfterMissing,
} = useCardGroups();
const { applyPrimaryColor } = useTheme();
const { show } = useToast();

const cards = ref<Card[]>([]);
const desktopCols = ref(DEFAULT_DESKTOP_COLS);
const workspaceLoading = ref(true);
const workspaceError = ref<string | null>(null);
const onlyVisible = ref(false);

const loginBusy = ref(false);
const loginError = ref<string | null>(null);

const onboardingInput = ref("");
const onboardingSaving = ref(false);
const onboardingError = ref<string | null>(null);

const version = ref("");

async function loadWorkspace(): Promise<void> {
  if (!isLoggedIn.value) return;

  workspaceLoading.value = true;
  workspaceError.value = null;

  try {
    const [settings, loadedCards] = await Promise.all([
      loadSettings(),
      listCards(),
      loadGroups(),
    ]);
    desktopCols.value = settings.desktopCols;
    cards.value = loadedCards;
    applyPrimaryColor(settings.primaryColor ?? null);
  } catch (loadError) {
    const details = describeAtlasError(loadError);
    if (details.needsLogin) {
      await handleUnauthorized();
      return;
    }
    workspaceError.value = details.message;
  } finally {
    workspaceLoading.value = false;
  }
}

async function handleUnauthorized(): Promise<void> {
  await clearSessionState();
  cards.value = [];
  workspaceError.value = null;
  applyPrimaryColor(null);
  loginError.value = "登录已过期，请重新登录";
}

async function handleLogin(payload: { username: string; password: string }): Promise<void> {
  loginBusy.value = true;
  loginError.value = null;

  try {
    await login(payload.username, payload.password);
    show("登录成功", "success");
    await loadWorkspace();
  } catch (loginFailure) {
    loginError.value = describeAtlasError(loginFailure).message;
  } finally {
    loginBusy.value = false;
  }
}

async function handleTokenLogin(token: string): Promise<void> {
  loginBusy.value = true;
  loginError.value = null;

  try {
    await loginWithToken(token);
    show("扩展令牌已生效", "success");
    await loadWorkspace();
  } catch (loginFailure) {
    loginError.value = describeAtlasError(loginFailure).message;
  } finally {
    loginBusy.value = false;
  }
}

async function handleOnlyVisible(value: boolean): Promise<void> {
  onlyVisible.value = value;
  await setOnlyVisible(value);
}

async function handleServerChanged(): Promise<void> {
  await reloadConfig();
  cards.value = [];
  workspaceError.value = null;
  loginError.value = null;
  applyPrimaryColor(null);

  if (isConfigured.value) await loadGroups();
  if (isLoggedIn.value) await loadWorkspace();
  else activeView.value = "page";
}

async function handleSessionChanged(): Promise<void> {
  await reloadConfig();

  if (isLoggedIn.value) {
    loginError.value = null;
    await loadWorkspace();
    return;
  }

  cards.value = [];
  workspaceError.value = null;
  applyPrimaryColor(null);
}

async function saveOnboarding(): Promise<void> {
  onboardingSaving.value = true;
  onboardingError.value = null;

  try {
    const origin = await saveServer(onboardingInput.value);
    onboardingInput.value = origin;
    show("服务器地址已保存", "success");
    activeView.value = "page";
    await loadGroups();
  } catch (saveError) {
    onboardingError.value =
      saveError instanceof AtlasError && saveError.code === "permission"
        ? "未获得该站点的访问权限，请到浏览器扩展详情页手动授予"
        : describeAtlasError(saveError).message;
  } finally {
    onboardingSaving.value = false;
  }
}

function openAtlas(): void {
  if (!serverUrl.value) return;
  void browser.tabs.create({ url: serverUrl.value });
}

onMounted(async () => {
  await reloadConfig();
  onlyVisible.value = await getOnlyVisible();
  onboardingInput.value = serverUrl.value ?? "";
  version.value = browser.runtime.getManifest().version;

  if (isConfigured.value) await loadGroups();
  if (isLoggedIn.value) await loadWorkspace();
});
</script>

<template>
  <div class="popup">
    <header class="popup__header">
      <div class="brand">
        <svg class="brand__mark" viewBox="0 0 1024 1024" aria-hidden="true">
          <path
            d="M512 1022.4v-104.7a404.1 404.1 0 0 0 343.3-189.4l88.5 55.8A508.2 508.2 0 0 1 512 1022.4z"
            fill="#BAD4EA"
          />
          <path
            d="M512 1022.4a510.2 510.2 0 1 1 431.8-238.2l-88.5-55.9A405.8 405.8 0 1 0 512 917.7z"
            fill="var(--atlas-primary)"
          />
        </svg>
        <div class="brand__text">
          <span class="brand__title">Atlas</span>
          <span class="brand__meta">
            <span class="brand__host">{{ serverHost || "未连接服务器" }}</span>
            <template v-if="isConfigured">
              <span aria-hidden="true">·</span>
              <span class="brand__user">{{ isLoggedIn ? session?.username ?? "扩展令牌" : "未登录" }}</span>
            </template>
          </span>
        </div>
      </div>

      <div class="header-actions">
        <AppButton
          v-if="isConfigured"
          variant="ghost"
          size="sm"
          @click="openAtlas"
        >
          打开 Atlas
        </AppButton>
        <AppButton variant="ghost" size="sm" @click="activeView = 'settings'">设置</AppButton>
      </div>
    </header>

    <div class="popup__tabs">
      <NavTabs v-model="activeView" />
    </div>

    <main class="popup__content">
      <div v-if="loading" class="popup__center"><Spinner size="lg" /></div>

      <SettingsPanel
        v-else-if="activeView === 'settings'"
        surface="popup"
        @server-changed="handleServerChanged"
        @session-changed="handleSessionChanged"
        @only-visible-change="handleOnlyVisible"
      />

      <section v-else-if="!isConfigured" class="onboarding">
        <StatusBanner tone="info" title="先连接 Atlas">
          填写服务器地址并授权，然后登录账号
        </StatusBanner>

        <form class="onboarding__form" @submit.prevent="saveOnboarding">
          <label class="field-label" for="atlas-onboarding-url">服务器地址</label>
          <input
            id="atlas-onboarding-url"
            v-model="onboardingInput"
            class="text-input"
            type="url"
            inputmode="url"
            placeholder="https://atlas.example.com"
            spellcheck="false"
            autocomplete="off"
          />
          <AppButton type="submit" block :loading="onboardingSaving">保存并授权</AppButton>
        </form>

        <StatusBanner v-if="onboardingError" tone="error">{{ onboardingError }}</StatusBanner>
        <p class="onboarding__hint">也可以在「设置」中查看完整配置与测试连接</p>
      </section>

      <section v-else-if="!isLoggedIn" class="gate">
        <StatusBanner tone="info">登录 Atlas 账号或使用扩展令牌后即可保存网页与导入书签</StatusBanner>
        <LoginForm
          :busy="loginBusy"
          :error="loginError"
          @submit="handleLogin"
          @token-submit="handleTokenLogin"
        />
      </section>

      <div v-else-if="workspaceLoading" class="popup__center"><Spinner size="lg" /></div>

      <StatusBanner v-else-if="workspaceError" tone="error" title="加载失败">
        {{ workspaceError }}
        <template #actions>
          <AppButton variant="secondary" size="sm" @click="loadWorkspace">重试</AppButton>
        </template>
      </StatusBanner>

      <CurrentPageView
        v-else-if="activeView === 'page'"
        :cards="cards"
        :desktop-cols="desktopCols"
        :server-url="serverUrl"
        :groups="groups"
        :group-uuid="selectedUuid"
        :groups-loading="groupsLoading"
        :groups-error="groupsError"
        :groups-notice="groupsNotice"
        :only-visible="onlyVisible"
        @update:group-uuid="selectGroup"
        @update:only-visible="handleOnlyVisible"
        @unauthorized="handleUnauthorized"
        @group-missing="refreshAfterMissing"
      />

      <BookmarksView
        v-else
        :groups="groups"
        :group-uuid="selectedUuid"
        :groups-loading="groupsLoading"
        :groups-error="groupsError"
        :groups-notice="groupsNotice"
        :only-visible="onlyVisible"
        @update:group-uuid="selectGroup"
        @update:only-visible="handleOnlyVisible"
        @unauthorized="handleUnauthorized"
        @group-missing="refreshAfterMissing"
      />
    </main>

    <footer class="popup__footer">
      <span>仅支持 http / https 网页</span>
      <span v-if="version">v{{ version }}</span>
    </footer>

    <ToastHost />
  </div>
</template>

<style scoped>
:global(html),
:global(body) {
  width: 384px;
  overflow-x: hidden;
}

:global(#app) {
  width: 384px;
}

.popup {
  display: flex;
  flex-direction: column;
  width: 384px;
  min-height: 420px;
  max-height: 600px;
  overflow: hidden;
  background: var(--atlas-bg);
}

.popup__header {
  display: flex;
  flex: none;
  gap: 8px;
  align-items: center;
  padding: 9px 12px;
  border-bottom: 1px solid var(--atlas-border);
  background: var(--atlas-surface);
}

.brand {
  display: flex;
  flex: 1;
  gap: 8px;
  align-items: center;
  min-width: 0;
}

.brand__mark {
  flex: none;
  width: 26px;
  height: 26px;
}

.brand__text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.3;
}

.brand__title {
  font-size: 13px;
  font-weight: 600;
}

.brand__meta {
  display: flex;
  gap: 4px;
  align-items: center;
  min-width: 0;
  font-size: 10px;
  color: var(--atlas-muted);
}

.brand__host {
  max-width: 130px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.brand__user {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.header-actions {
  display: flex;
  flex: none;
  gap: 2px;
  align-items: center;
}

.popup__tabs {
  flex: none;
  padding: 8px 12px 0;
}

.popup__content {
  flex: 1;
  min-height: 0;
  padding: 10px 12px;
  overflow-y: auto;
}

.popup__center {
  display: flex;
  justify-content: center;
  padding: 40px 0;
}

.popup__footer {
  display: flex;
  flex: none;
  gap: 8px;
  justify-content: space-between;
  padding: 6px 12px;
  border-top: 1px solid var(--atlas-border);
  background: var(--atlas-surface);
  font-size: 10px;
  color: var(--atlas-muted);
}

.onboarding,
.gate {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.onboarding__form {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.onboarding__hint {
  margin: 0;
  font-size: 11px;
  color: var(--atlas-muted);
}

.field-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--atlas-muted);
}

.text-input {
  width: 100%;
  padding: 7px 9px;
  border: 1px solid var(--atlas-border);
  border-radius: var(--atlas-radius-sm);
  background: var(--atlas-input-bg);
}

.text-input:focus {
  border-color: var(--atlas-primary);
}
</style>
