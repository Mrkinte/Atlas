import { describe, expect, it, vi } from "vitest";

const { listCardExtensions } = vi.hoisted(() => ({
  listCardExtensions: vi.fn(),
}));

vi.mock("@/apis/modules/extensions.ts", () => ({ listCardExtensions }));

import { loadExtensionCards } from "@/cards/extensionLoader";

describe("card extension loader", () => {
  it("扩展列表请求失败时不影响应用启动", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    listCardExtensions.mockRejectedValueOnce(new Error("offline"));

    await expect(loadExtensionCards()).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
