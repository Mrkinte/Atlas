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
}>();

const username = ref("");
const password = ref("");
const localError = ref<string | null>(null);

function handleSubmit(): void {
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

    <StatusBanner v-if="localError || error" tone="error">{{ localError || error }}</StatusBanner>

    <AppButton type="submit" block :loading="busy">登录</AppButton>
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
</style>
