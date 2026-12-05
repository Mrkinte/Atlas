import { onBeforeUnmount, onMounted, ref } from "vue";
import type { components } from "@/apis/schema";
import { getDockerStatus } from "@/apis/modules/docker.ts";

export type DockerStatus = components["schemas"]["DockerStatusResponse"];
export type DockerContainer = components["schemas"]["DockerContainerInfo"];

const POLL_MS = 5000;

export function useDockerStatus() {
  const status = ref<DockerStatus | null>(null);
  const failed = ref(false);
  /** 仅手动刷新期间为 true，定时轮询不改变按钮状态 */
  const refreshing = ref(false);

  let timer: number | undefined;
  let inflight: Promise<void> | null = null;

  async function request() {
    try {
      const { data, response } = await getDockerStatus();
      if (!response.ok || !data) {
        failed.value = true;
        return;
      }

      status.value = data;
      failed.value = false;
    } catch {
      failed.value = true;
    }
  }

  function fetchOnce() {
    inflight = request().finally(() => {
      inflight = null;
    });
    return inflight;
  }

  async function refresh(manual = false) {
    if (manual) refreshing.value = true;
    try {
      if (inflight) {
        if (!manual) return;
        // 轮询请求在途时手动刷新等它结束，避免点击被并发保护吞掉
        await inflight;
      }
      await fetchOnce();
    } finally {
      if (manual) refreshing.value = false;
    }
  }

  onMounted(() => {
    void refresh();
    timer = window.setInterval(() => void refresh(), POLL_MS);
  });

  onBeforeUnmount(() => {
    if (timer !== undefined) window.clearInterval(timer);
  });

  return { status, failed, refreshing, refresh };
}
