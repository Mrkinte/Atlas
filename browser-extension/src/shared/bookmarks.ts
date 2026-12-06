import { hostnameOf } from "./url";

export interface BookmarkNode {
  id: string;
  parentId?: string;
  title: string;
  url?: string;
  children?: BookmarkNode[];
}

export interface FlatBookmark {
  id: string;
  parentId: string | null;
  title: string;
  url: string;
  folderPath: string[];
}

export function isSupportedBookmarkUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function flattenBookmarks(nodes: BookmarkNode[], folderPath: string[] = []): FlatBookmark[] {
  const result: FlatBookmark[] = [];

  for (const node of nodes) {
    if (node.url) {
      result.push({
        id: node.id,
        parentId: node.parentId ?? null,
        title: node.title,
        url: node.url,
        folderPath,
      });
      continue;
    }

    if (!node.children?.length) continue;

    // 根节点 id 为 "0" 且没有标题，不进入展示路径
    const isRoot = node.id === "0" || node.title === "";
    const nextPath = isRoot ? folderPath : [...folderPath, node.title];
    result.push(...flattenBookmarks(node.children, nextPath));
  }

  return result;
}

export function filterSupportedBookmarks(items: FlatBookmark[]): FlatBookmark[] {
  return items.filter((item) => isSupportedBookmarkUrl(item.url));
}

export function searchBookmarks(items: FlatBookmark[], query: string): FlatBookmark[] {
  const keyword = query.trim().toLowerCase();
  if (!keyword) return items;

  return items.filter(
    (item) =>
      item.title.toLowerCase().includes(keyword) || item.url.toLowerCase().includes(keyword),
  );
}

/** 包含选中节点自身及其所有后代，用于文件夹级联选择 */
export function collectSubtreeIds(
  nodes: BookmarkNode[],
  rootIds: Iterable<string>,
): Set<string> {
  const roots = new Set(rootIds);
  const ids = new Set<string>();

  const collect = (node: BookmarkNode) => {
    ids.add(node.id);
    node.children?.forEach(collect);
  };

  const walk = (node: BookmarkNode) => {
    if (roots.has(node.id)) {
      collect(node);
      return;
    }
    node.children?.forEach(walk);
  };

  nodes.forEach(walk);
  return ids;
}

export function filterSelectedBookmarks(
  items: FlatBookmark[],
  selectedIds: Set<string>,
): FlatBookmark[] {
  return items.filter((item) => selectedIds.has(item.id));
}

export interface BookmarkRow {
  id: string;
  kind: "folder" | "bookmark";
  title: string;
  url?: string;
  depth: number;
  expanded: boolean;
  hasChildren: boolean;
  bookmarkCount: number;
}

export interface BookmarkRowOptions {
  query?: string;
  expanded?: Set<string>;
}

function isTreeWrapper(node: BookmarkNode): boolean {
  return !node.url && (node.id === "0" || node.title === "");
}

/** 扁平化出可直接渲染的行；空文件夹与不匹配搜索的文件夹会被隐藏 */
export function buildBookmarkRows(
  nodes: BookmarkNode[],
  options: BookmarkRowOptions = {},
): BookmarkRow[] {
  const keyword = options.query?.trim().toLowerCase() ?? "";
  const expanded = options.expanded;

  const walk = (node: BookmarkNode, depth: number): { rows: BookmarkRow[]; count: number } => {
    if (node.url) {
      if (!isSupportedBookmarkUrl(node.url)) return { rows: [], count: 0 };

      const title = node.title || hostnameOf(node.url) || node.url;
      if (
        keyword &&
        !title.toLowerCase().includes(keyword) &&
        !node.url.toLowerCase().includes(keyword)
      ) {
        return { rows: [], count: 0 };
      }

      return {
        rows: [
          {
            id: node.id,
            kind: "bookmark",
            title,
            url: node.url,
            depth,
            expanded: false,
            hasChildren: false,
            bookmarkCount: 1,
          },
        ],
        count: 1,
      };
    }

    const childRows: BookmarkRow[] = [];
    let count = 0;
    const childDepth = depth + (isTreeWrapper(node) ? 0 : 1);

    for (const child of node.children ?? []) {
      const result = walk(child, childDepth);
      childRows.push(...result.rows);
      count += result.count;
    }

    if (count === 0) return { rows: [], count: 0 };
    if (isTreeWrapper(node)) return { rows: childRows, count };

    const isExpanded = keyword ? true : (expanded?.has(node.id) ?? false);
    const row: BookmarkRow = {
      id: node.id,
      kind: "folder",
      title: node.title || "未命名文件夹",
      depth,
      expanded: isExpanded,
      hasChildren: true,
      bookmarkCount: count,
    };

    return {
      rows: isExpanded ? [row, ...childRows] : [row],
      count,
    };
  };

  return nodes.flatMap((node) => walk(node, 0).rows);
}

/** 文件夹 id 到其后代中 http/https 书签 id 的映射，用于文件夹级联勾选 */
export function collectSupportedLeafIdsByFolder(
  nodes: BookmarkNode[],
): Map<string, string[]> {
  const map = new Map<string, string[]>();

  const walk = (node: BookmarkNode): string[] => {
    if (node.url) return isSupportedBookmarkUrl(node.url) ? [node.id] : [];

    const leaves = (node.children ?? []).flatMap(walk);
    if (!isTreeWrapper(node)) map.set(node.id, leaves);
    return leaves;
  };

  nodes.forEach(walk);
  return map;
}
