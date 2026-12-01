import { fileURLToPath, URL } from "node:url";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

const target = process.env.ATLAS_EXT_TARGET === "firefox" ? "firefox" : "chrome";

export default defineConfig({
  plugins: [vue()],
  base: "./",
  publicDir: false,
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: {
    outDir: `dist/${target}`,
    emptyOutDir: true,
    target: "es2022",
    rollupOptions: {
      input: {
        popup: fileURLToPath(new URL("./popup.html", import.meta.url)),
        options: fileURLToPath(new URL("./options.html", import.meta.url)),
      },
    },
  },
});
