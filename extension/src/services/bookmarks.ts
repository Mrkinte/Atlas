import browser from "webextension-polyfill";
import {
  filterSupportedBookmarks,
  flattenBookmarks,
  type BookmarkNode,
  type FlatBookmark,
} from "../shared/bookmarks";

export async function readBookmarkNodes(): Promise<BookmarkNode[]> {
  const tree = await browser.bookmarks.getTree();
  return tree as unknown as BookmarkNode[];
}

export async function loadSupportedBookmarks(): Promise<FlatBookmark[]> {
  const nodes = await readBookmarkNodes();
  return filterSupportedBookmarks(flattenBookmarks(nodes));
}
