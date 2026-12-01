import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { build as esbuild } from "esbuild";
import sharp from "sharp";
import { build as viteBuild } from "vite";

const target = process.argv[2];
if (target !== "chrome" && target !== "firefox") {
  console.error("用法: node scripts/build.mjs <chrome|firefox>");
  process.exit(1);
}

const root = path.resolve(import.meta.dirname, "..");
const distDir = path.join(root, "dist", target);
const iconSizes = [16, 32, 48, 128];

process.env.ATLAS_EXT_TARGET = target;

await viteBuild({
  root,
  configFile: path.join(root, "vite.config.ts"),
  mode: "production",
  logLevel: "warning",
});

await esbuild({
  entryPoints: [path.join(root, "src/background/background.ts")],
  outfile: path.join(distDir, "background.js"),
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["chrome109", "firefox128"],
  minify: true,
  logLevel: "warning",
});

const manifestSource = path.join(root, "src/manifest", `${target}.json`);
const manifest = JSON.parse(await readFile(manifestSource, "utf8"));
await writeFile(
  path.join(distDir, "manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
  "utf8",
);

const faviconSvg = await readFile(path.join(root, "../webui/public/favicon.svg"));
const iconsDir = path.join(distDir, "icons");
await mkdir(iconsDir, { recursive: true });

for (const size of iconSizes) {
  await sharp(faviconSvg)
    .resize(size, size)
    .png()
    .toFile(path.join(iconsDir, `icon-${size}.png`));
}

const entries = await readdir(distDir, { withFileTypes: true });
console.log(`构建完成: ${target}`);
console.log(`  产物目录: ${distDir}`);
for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
  console.log(`  - ${entry.name}`);
}
