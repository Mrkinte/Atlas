import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
  build: {
    outDir: "../../src/card-extensions/MyCard",
    lib: {
      entry: "src/index.ts",
      formats: ["iife"],
      name: "AtlasCardTemplate",
      fileName: () => "index.js",
      cssFileName: "style",
    },
    cssCodeSplit: false,
    rolldownOptions: {
      external: ["vue", "naive-ui"],
      output: {
        globals: {
          vue: "AtlasCardRuntime.vue",
          "naive-ui": "AtlasCardRuntime.naiveUi",
        },
      },
    },
  },
});
