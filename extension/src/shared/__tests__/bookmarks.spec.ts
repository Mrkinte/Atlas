import { describe, expect, it } from "vitest";
import {
  collectSubtreeIds,
  filterSelectedBookmarks,
  filterSupportedBookmarks,
  flattenBookmarks,
  searchBookmarks,
  type BookmarkNode,
} from "../bookmarks";

const tree: BookmarkNode[] = [
  {
    id: "0",
    title: "",
    children: [
      {
        id: "1",
        parentId: "0",
        title: "书签栏",
        children: [
          { id: "b1", parentId: "1", title: "Atlas", url: "https://atlas.local/" },
          { id: "b2", parentId: "1", title: "FTP 服务", url: "ftp://nas.local/" },
          {
            id: "f1",
            parentId: "1",
            title: "内网",
            children: [
              { id: "b3", parentId: "f1", title: "NAS 管理", url: "http://nas:5000/" },
            ],
          },
        ],
      },
    ],
  },
];

describe("flattenBookmarks", () => {
  it("只产出带 url 的节点并带上文件夹路径", () => {
    const result = flattenBookmarks(tree);
    expect(result.map((item) => item.id)).toEqual(["b1", "b2", "b3"]);
    expect(result[0].folderPath).toEqual(["书签栏"]);
    expect(result[2].folderPath).toEqual(["书签栏", "内网"]);
  });
});

describe("filterSupportedBookmarks", () => {
  it("过滤掉非 http/https 书签", () => {
    const result = filterSupportedBookmarks(flattenBookmarks(tree));
    expect(result.map((item) => item.id)).toEqual(["b1", "b3"]);
  });
});

describe("searchBookmarks", () => {
  const items = flattenBookmarks(tree);

  it("按标题或 URL 搜索且忽略大小写", () => {
    expect(searchBookmarks(items, "atlas").map((item) => item.id)).toEqual(["b1"]);
    expect(searchBookmarks(items, "NAS").map((item) => item.id)).toEqual(["b2", "b3"]);
  });

  it("空关键词返回全部", () => {
    expect(searchBookmarks(items, "  ")).toHaveLength(items.length);
  });
});

describe("collectSubtreeIds 与级联选择", () => {
  it("选中文件夹时包含全部后代", () => {
    const ids = collectSubtreeIds(tree, ["f1"]);
    expect([...ids].sort()).toEqual(["b3", "f1"]);

    const selected = filterSelectedBookmarks(flattenBookmarks(tree), ids);
    expect(selected.map((item) => item.id)).toEqual(["b3"]);
  });

  it("选中根级文件夹时包含所有书签", () => {
    const ids = collectSubtreeIds(tree, ["1"]);
    expect([...ids].sort()).toEqual(["1", "b1", "b2", "b3", "f1"]);
  });

  it("未选中的 id 不产生影响", () => {
    expect(collectSubtreeIds(tree, ["missing"]).size).toBe(0);
  });
});
