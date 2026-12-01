import { computed, ref } from "vue";
import { buildCreateServiceCardRequestAt, cardsOfGroup, planCardPlacements } from "../shared/cardFactory";
import {
  buildBookmarkRows,
  collectSupportedLeafIdsByFolder,
  filterSupportedBookmarks,
  flattenBookmarks,
  type BookmarkNode,
  type FlatBookmark,
} from "../shared/bookmarks";
import { collectServiceCardUrls } from "../shared/duplicate";
import { describeAtlasError } from "../shared/errors";
import { createIconResolver, splitImportCandidates } from "../shared/import";
import { AtlasError } from "../shared/types";
import { hostnameOf } from "../shared/url";
import { readBookmarkNodes } from "../services/bookmarks";
import { createCard, listCards } from "../services/cards";
import { uploadFavicon } from "../services/favicon";
import { loadSettings } from "../services/settings";
import { getCardWidth } from "../services/storage";

export interface BookmarkImportHooks {
  getGroupUuid: () => string | null;
  getOnlyVisible: () => boolean;
  onUnauthorized: () => Promise<void> | void;
  onGroupMissing: () => Promise<void> | void;
}

export interface ImportFailure {
  id: string;
  title: string;
  url: string;
  message: string;
}

export interface ImportSummary {
  total: number;
  success: number;
  skipped: number;
  failed: number;
  cancelled: boolean;
}

const IMPORT_CONCURRENCY = 3;

export function useBookmarkImport(hooks: BookmarkImportHooks) {
  const nodes = ref<BookmarkNode[]>([]);
  const loading = ref(true);
  const loadError = ref<string | null>(null);

  const query = ref("");
  const expandedIds = ref<Set<string>>(new Set());
  const selectedIds = ref<Set<string>>(new Set());
  const skipExisting = ref(true);
  const fetchIcons = ref(true);

  const importing = ref(false);
  const cancelRequested = ref(false);
  const progress = ref({ total: 0, done: 0, success: 0, skipped: 0, failed: 0 });
  const failures = ref<ImportFailure[]>([]);
  const summary = ref<ImportSummary | null>(null);
  const error = ref<string | null>(null);

  const flatBookmarks = computed<FlatBookmark[]>(() =>
    filterSupportedBookmarks(flattenBookmarks(nodes.value)),
  );

  const rows = computed(() =>
    buildBookmarkRows(nodes.value, { query: query.value, expanded: expandedIds.value }),
  );

  const leafIdsByFolder = computed(() => collectSupportedLeafIdsByFolder(nodes.value));

  const visibleBookmarkIds = computed(() =>
    rows.value.filter((row) => row.kind === "bookmark").map((row) => row.id),
  );

  const selectedBookmarks = computed(() =>
    flatBookmarks.value.filter((item) => selectedIds.value.has(item.id)),
  );

  const selectedCount = computed(() => selectedIds.value.size);

  const progressPercent = computed(() => {
    if (progress.value.total === 0) return 100;
    return Math.round((progress.value.done / progress.value.total) * 100);
  });

  async function load(): Promise<void> {
    loading.value = true;
    loadError.value = null;
    try {
      const tree = await readBookmarkNodes();
      nodes.value = tree;

      const supported = new Set(flatBookmarks.value.map((item) => item.id));
      selectedIds.value = new Set(
        [...selectedIds.value].filter((id) => supported.has(id)),
      );
      expandedIds.value = new Set(
        buildBookmarkRows(tree, { expanded: new Set() })
          .filter((row) => row.kind === "folder")
          .map((row) => row.id),
      );
    } catch (loadFailure) {
      loadError.value = describeAtlasError(loadFailure).message;
    } finally {
      loading.value = false;
    }
  }

  function toggleExpanded(id: string): void {
    const next = new Set(expandedIds.value);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    expandedIds.value = next;
  }

  function toggleBookmark(id: string, checked: boolean): void {
    const next = new Set(selectedIds.value);
    if (checked) next.add(id);
    else next.delete(id);
    selectedIds.value = next;
  }

  function toggleFolder(folderId: string, checked: boolean): void {
    const leaves = leafIdsByFolder.value.get(folderId) ?? [];
    const next = new Set(selectedIds.value);
    for (const leaf of leaves) {
      if (checked) next.add(leaf);
      else next.delete(leaf);
    }
    selectedIds.value = next;
  }

  function folderSelection(folderId: string): { checked: boolean; indeterminate: boolean } {
    const leaves = leafIdsByFolder.value.get(folderId) ?? [];
    if (leaves.length === 0) return { checked: false, indeterminate: false };

    const picked = leaves.filter((leaf) => selectedIds.value.has(leaf)).length;
    return {
      checked: picked === leaves.length,
      indeterminate: picked > 0 && picked < leaves.length,
    };
  }

  function selectVisible(): void {
    const next = new Set(selectedIds.value);
    for (const id of visibleBookmarkIds.value) next.add(id);
    selectedIds.value = next;
  }

  function clearSelection(): void {
    selectedIds.value = new Set();
  }

  function resetImportState(): void {
    progress.value = { total: 0, done: 0, success: 0, skipped: 0, failed: 0 };
    failures.value = [];
    summary.value = null;
    error.value = null;
    cancelRequested.value = false;
  }

  function cancel(): void {
    if (!importing.value) return;
    cancelRequested.value = true;
  }

  async function startImport(ids?: string[]): Promise<void> {
    if (importing.value) return;

    const groupUuid = hooks.getGroupUuid();
    if (!groupUuid) {
      error.value = "请先选择目标分组";
      return;
    }

    const targetSet = ids ? new Set(ids) : null;
    const targets = targetSet
      ? flatBookmarks.value.filter((item) => targetSet.has(item.id))
      : selectedBookmarks.value;

    if (targets.length === 0) {
      error.value = "请先选择要导入的书签";
      return;
    }

    resetImportState();
    importing.value = true;

    try {
      const [cards, settings, width] = await Promise.all([
        listCards(),
        loadSettings(),
        getCardWidth(),
      ]);
      const existingUrls = collectServiceCardUrls(cards);
      const split = splitImportCandidates(targets, existingUrls, skipExisting.value);

      progress.value.total = split.pending.length;
      progress.value.skipped = split.skipped.length;

      const placements = planCardPlacements(
        cardsOfGroup(cards, groupUuid),
        settings.desktopCols,
        split.pending.length,
        width,
      );
      const pending = split.pending;
      const resolveIcon = createIconResolver(uploadFavicon);

      let cursor = 0;
      const worker = async (): Promise<void> => {
        while (!cancelRequested.value) {
          const index = cursor;
          cursor += 1;
          if (index >= pending.length) return;

          const item = pending[index];
          try {
            const icon = fetchIcons.value ? await resolveIcon(item.url) : null;
            const request = buildCreateServiceCardRequestAt(
              {
                url: item.url,
                name: item.title || hostnameOf(item.url) || item.url,
                groupUuid,
                onlyVisible: hooks.getOnlyVisible(),
                desktopCols: settings.desktopCols,
                icon,
              },
              placements[index],
            );
            await createCard(request);
            progress.value.success += 1;
          } catch (createError) {
            const details = describeAtlasError(createError);

            if (details.needsLogin) {
              cancelRequested.value = true;
              await hooks.onUnauthorized();
              return;
            }

            if (createError instanceof AtlasError && createError.code === "notFound") {
              cancelRequested.value = true;
              progress.value.failed += 1;
              await hooks.onGroupMissing();
              error.value = "目标分组已不存在，已重新加载分组，请重新选择";
              return;
            }

            if (details.readonly) {
              cancelRequested.value = true;
              progress.value.failed += 1;
              error.value = details.message;
              return;
            }

            progress.value.failed += 1;
            failures.value = [
              ...failures.value,
              { id: item.id, title: item.title, url: item.url, message: details.message },
            ];
          } finally {
            progress.value.done += 1;
          }
        }
      };

      const workerCount = Math.min(IMPORT_CONCURRENCY, pending.length);
      await Promise.all(Array.from({ length: workerCount }, () => worker()));

      summary.value = {
        total: targets.length,
        success: progress.value.success,
        skipped: progress.value.skipped,
        failed: progress.value.failed,
        cancelled: cancelRequested.value,
      };
    } catch (importError) {
      const details = describeAtlasError(importError);
      if (details.needsLogin) {
        await hooks.onUnauthorized();
      } else {
        error.value = details.message;
      }
    } finally {
      importing.value = false;
    }
  }

  async function retryFailed(): Promise<void> {
    const ids = failures.value.map((item) => item.id);
    if (ids.length === 0) return;
    await startImport(ids);
  }

  return {
    nodes,
    loading,
    loadError,
    query,
    expandedIds,
    selectedIds,
    skipExisting,
    fetchIcons,
    importing,
    cancelRequested,
    progress,
    progressPercent,
    failures,
    summary,
    error,
    rows,
    leafIdsByFolder,
    selectedCount,
    visibleBookmarkIds,
    load,
    toggleExpanded,
    toggleBookmark,
    toggleFolder,
    folderSelection,
    selectVisible,
    clearSelection,
    startImport,
    cancel,
    retryFailed,
  };
}
