import type { Component } from "vue";

declare global {
  interface Window {
    AtlasCardRuntime: {
      register: (plugin: {
        name: string;
        label?: string;
        display: Component;
        editor?: Component;
        minWidth: number;
        minHeight: number;
        previewSpan?: number;
        defaultConfig: Record<string, unknown>;
      }) => boolean;
    };
  }
}

declare module "*.vue" {
  import type { DefineComponent } from "vue";

  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>;
  export default component;
}
