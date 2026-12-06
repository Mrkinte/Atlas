import { computed, ref, watch } from "vue";
import browser from "webextension-polyfill";
import { buildCreateServiceCardRequest } from "../shared/cardFactory";
import { isDuplicateUrl } from "../shared/duplicate";
import { describeAtlasError } from "../shared/errors";
import { DEFAULT_DESKTOP_COLS } from "../shared/layout";
import { AtlasError, type Card } from "../shared/types";
import { hostnameOf, isSupportedPageUrl, normalizeUrl, parseAddPageTarget } from "../shared/url";
import { createCard } from "../services/cards";
import { uploadFavicon } from "../services/favicon";
import { getCardWidth } from "../services/storage";

export interface AddPageHooks {
  getGroupUuid: () => string | null;
  getGroupName: () => string;
  getOnlyVisible: () => boolean;
  onUnauthorized: () => Promise<void> | void;
  onGroupMissing: () => Promise<void> | void;
}

export interface AddPageSuccess {
  name: string;
  groupName: string;
  fromMenu: boolean;
}

export function useAddCurrentPage(hooks: AddPageHooks) {
  const loading = ref(true);
  const unsupported = ref(false);
  const loadError = ref<string | null>(null);
  const pageUrl = ref("");
  const pageTitle = ref("");
  const fromMenu = ref(false);
  const name = ref("");
  const description = ref("");
  const duplicate = ref(false);
  const duplicateNotice = ref(false);
  const submitting = ref(false);
  const success = ref<AddPageSuccess | null>(null);
  const error = ref<string | null>(null);

  let existingCards: Card[] = [];
  let desktopCols = DEFAULT_DESKTOP_COLS;

  const usableUrl = computed(() => isSupportedPageUrl(pageUrl.value));
  const urlInvalid = computed(() => pageUrl.value.trim() !== "" && !usableUrl.value);
  const hostname = computed(() => hostnameOf(pageUrl.value));

  // 地址可编辑，重复提示与校验结果必须跟着改后的值走
  watch(pageUrl, () => {
    duplicateNotice.value = false;
    duplicate.value = usableUrl.value && isDuplicateUrl(existingCards, pageUrl.value.trim());
  });

  function resetForm(): void {
    name.value = pageTitle.value;
    description.value = "";
    error.value = null;
    duplicateNotice.value = false;
    success.value = null;
    duplicate.value = usableUrl.value && isDuplicateUrl(existingCards, pageUrl.value.trim());
  }

  async function init(cards: Card[], cols: number): Promise<void> {
    existingCards = cards;
    desktopCols = Math.max(1, cols || DEFAULT_DESKTOP_COLS);
    loading.value = true;
    loadError.value = null;
    unsupported.value = false;
    success.value = null;

    try {
      const menuTarget = parseAddPageTarget(window.location.search);
      let url = "";
      let title = "";

      if (menuTarget) {
        url = menuTarget.url;
        title = menuTarget.title;
        fromMenu.value = true;
      } else {
        const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
        url = tab?.url ?? "";
        title = tab?.title?.trim() || hostnameOf(url);
        fromMenu.value = false;
      }

      pageUrl.value = url;
      pageTitle.value = title;

      if (!isSupportedPageUrl(url)) {
        unsupported.value = true;
        return;
      }

      resetForm();
    } catch {
      loadError.value = "无法读取当前标签页，请关闭弹窗后重试";
    } finally {
      loading.value = false;
    }
  }

  function addAnother(): void {
    resetForm();
  }

  async function submit(force = false): Promise<void> {
    if (submitting.value) return;

    const target = normalizeUrl(pageUrl.value);
    if (!target) {
      error.value = "请输入以 http:// 或 https:// 开头的网址";
      return;
    }

    if (!force && duplicate.value) {
      duplicateNotice.value = true;
      return;
    }

    const groupUuid = hooks.getGroupUuid();
    if (!groupUuid) {
      error.value = "请先选择分组";
      return;
    }

    submitting.value = true;
    error.value = null;
    duplicateNotice.value = false;

    const cardName = name.value.trim() || pageTitle.value || hostname.value || target;

    try {
      const icon = await uploadFavicon(target);
      const width = await getCardWidth();
      const request = buildCreateServiceCardRequest({
        url: target,
        name: cardName,
        description: description.value.trim(),
        icon,
        groupUuid,
        onlyVisible: hooks.getOnlyVisible(),
        desktopCols,
        width,
        existingCards,
      });

      const created = await createCard(request);
      if (created) existingCards = [...existingCards, created];

      success.value = {
        name: cardName,
        groupName: hooks.getGroupName() || "所选分组",
        fromMenu: fromMenu.value,
      };
    } catch (submitError) {
      const details = describeAtlasError(submitError);

      if (details.needsLogin) {
        await hooks.onUnauthorized();
        return;
      }

      if (submitError instanceof AtlasError && submitError.code === "notFound") {
        await hooks.onGroupMissing();
        error.value = "目标分组已不存在，已重新加载分组，请重新选择";
        return;
      }

      error.value = details.message;
    } finally {
      submitting.value = false;
    }
  }

  return {
    loading,
    unsupported,
    loadError,
    pageUrl,
    pageTitle,
    urlInvalid,
    hostname,
    fromMenu,
    name,
    description,
    duplicate,
    duplicateNotice,
    submitting,
    success,
    error,
    init,
    submit,
    addAnother,
  };
}
