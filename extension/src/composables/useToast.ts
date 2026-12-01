import { ref } from "vue";

export type ToastTone = "info" | "success" | "error";

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

const items = ref<ToastItem[]>([]);
let nextId = 0;

export function useToast() {
  function dismiss(id: number): void {
    items.value = items.value.filter((item) => item.id !== id);
  }

  function show(message: string, tone: ToastTone = "info", duration = 4000): number {
    const id = (nextId += 1);
    items.value = [...items.value, { id, message, tone }];
    setTimeout(() => dismiss(id), duration);
    return id;
  }

  return { items, show, dismiss };
}
