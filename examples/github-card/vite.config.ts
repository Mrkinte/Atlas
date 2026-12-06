import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
  build: {
    lib: {
      entry: "src/index.ts",
      formats: ["iife"],
      name: "AtlasGitHubCard",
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
