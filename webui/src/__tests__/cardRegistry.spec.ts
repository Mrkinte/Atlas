import { effect } from "vue";
import { describe, expect, it, vi } from "vitest";
import type { Component } from "vue";
import type { CardPlugin } from "@/cards/types";
import {
  getCardPlugin,
  listCardPlugins,
  registerBuiltInCard,
  registerCard,
  unregisterCard,
} from "@/cards/registry";

function createPlugin(name: string): CardPlugin {
  return {
    name,
    display: {} as Component,
    minWidth: 1,
    minHeight: 1,
    defaultConfig: {},
  };
}

describe("card registry", () => {
  it("扩展注册后可见且可卸载", () => {
    const plugin = createPlugin("ExtVisibleCard");

    expect(registerCard(plugin)).toBe(true);
    expect(getCardPlugin(plugin.name)).toEqual(plugin);
    expect(listCardPlugins()).toContainEqual(plugin);

    expect(unregisterCard(plugin.name)).toBe(true);
    expect(getCardPlugin(plugin.name)).toBeUndefined();
    expect(listCardPlugins()).not.toContainEqual(plugin);
  });

  it("内置卡片不能被扩展覆盖或卸载", () => {
    const builtIn = createPlugin("BuiltInCard");
    registerBuiltInCard(builtIn);

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect(registerCard(createPlugin("BuiltInCard"))).toBe(false);
      expect(unregisterCard(builtIn.name)).toBe(false);
    } finally {
      warn.mockRestore();
    }

    expect(getCardPlugin(builtIn.name)).toEqual(builtIn);
  });

  it("注册与卸载会触发依赖注册表的副作用", () => {
    const plugin = createPlugin("ExtReactiveCard");
    let runs = 0;

    const stop = effect(() => {
      listCardPlugins();
      runs++;
    });

    registerCard(plugin);
    expect(runs).toBe(2);

    unregisterCard(plugin.name);
    expect(runs).toBe(3);

    stop();
  });
});
