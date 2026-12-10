<script setup lang="ts">
import { ref } from "vue";
import AppButton from "./AppButton.vue";
import StatusBanner from "./StatusBanner.vue";

defineProps<{
  busy?: boolean;
  error?: string | null;
}>();

const emit = defineEmits<{
  (event: "submit", payload: { username: string; password: string }): void;
  (event: "token-submit", token: string): void;
}>();

const username = ref("");
const password = ref("");
const token = ref("");
const useToken = ref(false);
const localError = ref<string | null>(null);

function toggleMode(): void {
  useToken.value = !useToken.value;
  localError.value = null;
}

function handleSubmit(): void {
  if (useToken.value) {
    if (!token.value.trim()) {
      localError.value = "请输入扩展令牌";
      return;
    }

    localError.value = null;
    emit("token-submit", token.value.trim());
    return;
  }

  if (!username.value.trim() || !password.value) {
    localError.value = "请输入用户名和密码";
    return;
  }

  localError.value = null;
  emit("submit", { username: username.value.trim(), password: password.value });
}
</script>

<template>
  <form class="login-form" @submit.prevent="handleSubmit">
    <template v-if="useToken">
      <div class="login-form__field">
        <label class="login-form__label" for="atlas-login-token">扩展令牌</label>
        <input
          id="atlas-login-token"
          v-model="token"
          class="login-form__input"
          type="text"
          autocomplete="off"
          spellcheck="false"
          placeholder="在 Atlas「账户安全」中生成"
        />
      </div>

      <p class="login-form__hint">
        飞牛网关部署请使用此方式；令牌仅允许操作卡片，重新生成后旧令牌立即失效。
      </p>
    </template>

    <template v-else>
      <div class="login-form__field">
        <label class="login-form__label" for="atlas-login-username">用户名</label>
        <input
          id="atlas-login-username"
          v-model="username"
          class="login-form__input"
          type="text"
          autocomplete="username"
          spellcheck="false"
        />
      </div>

      <div class="login-form__field">
        <label class="login-form__label" for="atlas-login-password">密码</label>
        <input
          id="atlas-login-password"
          v-model="password"
          class="login-form__input"
          type="password"
          autocomplete="current-password"
        />
      </div>
    </template>

    <StatusBanner v-if="localError || error" tone="error">{{ localError || error }}</StatusBanner>

    <AppButton type="submit" block :loading="busy">
      {{ useToken ? "应用令牌" : "登录" }}
    </AppButton>

    <button class="login-form__mode" type="button" @click="toggleMode">
      {{ useToken ? "改用账号密码" : "使用扩展令牌" }}
    </button>
  </form>
</template>

<style scoped>
.login-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.login-form__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.login-form__label {
  font-size: 12px;
  font-weight: 600;
  color: var(--atlas-muted);
}

.login-form__input {
  width: 100%;
  padding: 7px 9px;
  border: 1px solid var(--atlas-border);
  border-radius: var(--atlas-radius-sm);
  background: var(--atlas-input-bg);
}

.login-form__input:focus {
  border-color: var(--atlas-primary);
}

.login-form__hint {
  margin: 0;
  font-size: 11px;
  color: var(--atlas-muted);
}

.login-form__mode {
  align-self: center;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--atlas-primary);
  font-size: 12px;
  cursor: pointer;
}
</style>
