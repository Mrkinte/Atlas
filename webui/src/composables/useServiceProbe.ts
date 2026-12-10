import { onBeforeUnmount, reactive, watch } from "vue";
import type { PlatformCardRequired } from "@/cards/types.ts";
import { getCardPlugin } from "@/cards/registry.ts";
import { probeService } from "@/cards/ServiceCard/probe.ts";
import { settings } from "@/stores/settings.ts";
import {
  createServiceProbeScheduler,
  type ServiceProbeEntry,
} from "@/services/serviceProbeScheduler.ts";
import { whenFirstScreenPainted } from "@/services/firstScreenPaint.ts";

/**
 * 首页服务探测，把调度器接到 Vue 响应式状态与生命周期上
 * 探测目标由插件注册的 probeTarget 声明
 */
export function useServiceProbe(cards: () => PlatformCardRequired[]) {
  const entries = reactive(new Map<string, ServiceProbeEntry>());
  let started = false;
  let disposed = false;
  let startTimer: ReturnType<typeof setTimeout> | undefined;

  const scheduler = createServiceProbeScheduler({
    resolveTarget: (card) => getCardPlugin(card.type)?.probeTarget?.(card.config) ?? null,
    probe: probeService,
    onEntry: (cardId, entry) => entries.set(cardId, entry),
    onRemove: (cardId) => entries.delete(cardId),
  });

  function sync() {
    if (!started || disposed) return;
    scheduler.sync(settings.serviceProbeEnabled ? cards() : []);
  }

  watch([cards, () => settings.serviceProbeEnabled], sync, { immediate: true });

  // 卡片首帧绘制后再启动探测，避免与布局、卡片图标争抢首屏带宽
  whenFirstScreenPainted().then(() => {
    if (disposed) return;

    startTimer = setTimeout(() => {
      startTimer = undefined;
      if (disposed) return;
      started = true;
      sync();
    }, 0);
  });

  onBeforeUnmount(() => {
    disposed = true;
    if (startTimer !== undefined) clearTimeout(startTimer);
    scheduler.dispose();
  });

  return { entries };
}
