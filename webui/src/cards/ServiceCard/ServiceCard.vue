<script lang="ts" setup>
import { computed, inject, ref } from "vue";
import type { DropdownOption } from "naive-ui";
import { useDialog } from "naive-ui";
import Image24Regular from "@vicons/fluent/es/Image24Regular.js";
import { SERVICE_PROBE_KEY } from "@/composables/serviceProbeContext.ts";
import type { ServiceCardConfig } from "@/cards/ServiceCard/config.ts";
import { withBase } from "@/utils/basePath.ts";
import {
  isValidHttpUrl,
  isFnAppRelayHost,
  resolveAutoServiceUrl,
  resolveFnRemoteUrl,
} from "@/cards/ServiceCard/target.ts";

const props = withDefaults(defineProps<Partial<ServiceCardConfig>>(), {
  name: "",
  description: "",
  hostMode: "auto",
  protocol: "auto",
  port: 8080,
  path: "",
  url1: "",
  url2: "",
  url3: "",
  icon: "",
  openMethod: "_blank",
  fnType: undefined,
  fnPrefix: "",
  fnGatewayPrefix: "",
});

/** 首页注入的探测结果，编辑器预览等没有注入时为 null，不展示状态 */
const probe = inject(SERVICE_PROBE_KEY, null);
const dialog = useDialog();

/** 有探测结果时才渲染状态点，避免未参与探测的卡片出现空占位 */
const hasProbe = computed(() => probe?.value !== undefined);

/** 状态文案：探测中显示省略号，在线显示耗时，离线区分超时与不可达 */
const probeLabel = computed(() => {
  const entry = probe?.value;
  if (!entry) return "";
  if (entry.state === "probing") return "…";
  if (entry.state === "online") return `${entry.latencyMs}ms`;
  if (entry.reason === "auth") return "需登录";
  if (entry.reason === "mixed-content") return "受限";
  return entry.reason === "timeout" ? "超时" : "不可达";
});

const probeClass = computed(() => {
  const entry = probe?.value;
  if (!entry) return "";
  if (entry.state === "online" && entry.via === "server") {
    return "service-card__probe--server";
  }
  if (entry.state === "offline" && entry.reason === "mixed-content") {
    return "service-card__probe--blocked";
  }
  if (entry.state === "offline" && entry.reason === "auth") {
    return "service-card__probe--auth";
  }
  return `service-card__probe--${entry.state}`;
});

/** 宽度不足时补充状态含义 */
const probeTitle = computed(() => {
  const entry = probe?.value;
  if (!entry) return "";
  if (entry.state === "probing") return "正在探测连通性";
  if (entry.state === "online") {
    return entry.via === "server"
      ? `经 Atlas 后端探测可达，延迟 ${entry.latencyMs}ms，但不代表当前设备可直接访问`
      : `可达，延迟 ${entry.latencyMs}ms`;
  }
  if (entry.reason === "auth") {
    return "飞牛网关要求登录或无权限";
  }
  if (entry.reason === "mixed-content") {
    return "当前页面为 HTTPS，浏览器禁止探测 HTTP 服务，请改用 HTTPS 地址，或通过 HTTP 访问 Atlas";
  }
  const reason = entry.reason === "timeout" ? "探测超时" : "无法连接";
  return entry.via === "server" ? `${reason}（由 Atlas 后端探测）` : reason;
});

/** 手动模式候选网址，过滤掉非法值 */
const manualUrls = computed(() =>
  [props.url1, props.url2, props.url3]
    .map((url) => url?.trim() ?? "")
    .filter((url) => isValidHttpUrl(url)),
);

const autoUrl = computed(() => resolveAutoServiceUrl(props.port, props.path, props.protocol));

/** 飞牛 app 的应用代理域，跳转其他服务缺登录态 */
const isAppRelay = computed(() => isFnAppRelayHost());

/** 飞牛远程绑定的地址，局域网或未绑定时为空串 */
const fnRemoteUrl = computed(() =>
  resolveFnRemoteUrl(
    props.fnPrefix,
    props.fnType,
    props.fnGatewayPrefix,
    isAppRelay.value,
  ),
);

const showUrlMenu = ref(false);
const urlOptions = computed<DropdownOption[]>(() =>
  manualUrls.value.map((url, index) => ({
    label: url,
    key: String(index),
  })),
);

function openUrl(url: string) {
  if (!url) return;
  if (props.openMethod === "_self") {
    window.location.href = url;
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

/** 飞牛 app 内跳转前先说明影响，确认后按原规则跳转 */
function confirmAppRelay(reason: string, onConfirm: () => void) {
  dialog.warning({
    title: "继续访问？",
    content: reason,
    positiveText: "继续访问",
    negativeText: "取消",
    onPositiveClick: onConfirm,
  });
}

function handleCardClick() {
  const remote = fnRemoteUrl.value;
  if (remote) {
    if (isAppRelay.value) {
      confirmAppRelay(
        "飞牛 app 内置浏览器可能无法携带登录态，跳转后可能被网关拒绝（提示 invalid token）或打不开。建议改用系统浏览器打开 Atlas 后再访问。",
        () => openUrl(remote),
      );
      return;
    }
    openUrl(remote);
    return;
  }

  if (props.hostMode === "manual") {
    if (manualUrls.value.length === 1) {
      openUrl(manualUrls.value[0]);
      return;
    }
    // 手动模式：先在上方列出待选网址，选择后再跳转
    showUrlMenu.value = manualUrls.value.length > 0 && !showUrlMenu.value;
    return;
  }

  if (isAppRelay.value) {
    confirmAppRelay(
      "自动地址基于飞牛 app 的代理域拼接，其他端口未经过代理，跳转后可能无法连接。建议为该卡片填写局域网地址，或改用浏览器访问。",
      () => openUrl(autoUrl.value),
    );
    return;
  }

  openUrl(autoUrl.value);
}

function handleSelectUrl(key: string) {
  showUrlMenu.value = false;
  const url = manualUrls.value[Number(key)];
  if (url) openUrl(url);
}
</script>

<template>
  <n-dropdown
    :on-clickoutside="() => (showUrlMenu = false)"
    :on-select="handleSelectUrl"
    :options="urlOptions"
    :show="showUrlMenu"
    placement="top"
    trigger="manual"
  >
    <div class="service-card__trigger" @click="handleCardClick">
      <!-- 状态角标浮在右上角，不占正文空间 -->
      <n-tooltip v-if="hasProbe">
        <template #trigger>
          <div :class="probeClass" class="service-card__probe">
            <span class="service-card__probe-dot" />
            <span class="service-card__probe-text">{{ probeLabel }}</span>
          </div>
        </template>
        {{ probeTitle }}
      </n-tooltip>
      <n-tooltip placement="bottom">
        <template #trigger>
          <n-card
            :content-style="{ padding: '7px', overflow: 'hidden' }"
            class="service-card"
            hoverable
            size="small"
          >
            <n-flex :wrap="false" align="center" class="service-card__body">
              <n-icon :size="48">
                <Image24Regular v-if="!props.icon" />
                <img
                  v-else
                  :src="withBase(props.icon)"
                  alt=""
                  width="48px"
                  loading="lazy"
                  decoding="async"
                />
              </n-icon>
              <n-flex :size="0" class="service-card__meta" vertical>
                <div class="service-card__name">{{ props.name }}</div>
                <div class="service-card__desc">{{ props.description }}</div>
              </n-flex>
            </n-flex>
          </n-card>
        </template>
        {{ props.name }}
      </n-tooltip>
    </div>
  </n-dropdown>
</template>

<style scoped>
.service-card__trigger {
  position: relative;
  width: 100%;
  height: 100%;
}

.service-card {
  width: 100%;
  height: 100%;
  cursor: pointer;
}

.service-card__body {
  width: 100%;
  height: 100%;
}

/* 文字列占满图标右侧空间，窄卡片才能正确省略而不是撑出卡片 */
.service-card__meta {
  flex: 1;
  min-width: 0;
}

.service-card__name {
  font-size: 1rem;
  font-weight: bold;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 浮在右上角，不改变正文排版 */
.service-card__probe {
  position: absolute;
  top: 3px;
  right: 5px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 5px;
  border-radius: 8px;
  font-size: 10px;
  line-height: 14px;
  white-space: nowrap;
  background-color: rgba(127, 127, 127, 0.18);
}

.service-card__probe-dot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: #909399;
}

.service-card__probe--probing .service-card__probe-dot {
  animation: service-probe-pulse 1.2s ease-in-out infinite;
}

.service-card__probe--online .service-card__probe-dot {
  background-color: #18a058;
}

.service-card__probe--offline .service-card__probe-dot {
  background-color: #d03050;
}

/* 由 Atlas 主机兜底探测，不能等同于访问者设备可达 */
.service-card__probe--server .service-card__probe-dot {
  background-color: #2080f0;
}

.service-card__probe--server .service-card__probe-text {
  max-width: 6em;
}

/* 浏览器策略导致无法探测，与真正的离线区分开 */
.service-card__probe--blocked .service-card__probe-dot {
  background-color: #f0a020;
}

/* 网关要求登录，服务本身未必离线 */
.service-card__probe--auth .service-card__probe-dot {
  background-color: #f0a020;
}

.service-card__probe-text {
  max-width: 4.5em;
  overflow: hidden;
  text-overflow: ellipsis;
}

@keyframes service-probe-pulse {
  50% {
    opacity: 0.35;
  }
}

.service-card__desc {
  font-size: 0.8rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
