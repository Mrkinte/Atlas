import { readFile, readdir, mkdir, rm } from "node:fs/promises";
import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

const target = process.argv[2];
if (target !== "chrome" && target !== "firefox") {
  console.error("用法: node scripts/pack.mjs <chrome|firefox>");
  process.exit(1);
}

const root = path.resolve(import.meta.dirname, "..");
const distDir = path.join(root, "dist", target);
const artifactsDir = path.join(root, "artifacts");

async function listFiles(dir, prefix = "") {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...(await listFiles(path.join(dir, entry.name), relative)));
    else files.push(relative);
  }

  return files;
}

const manifest = JSON.parse(await readFile(path.join(distDir, "manifest.json"), "utf8"));
await mkdir(artifactsDir, { recursive: true });

const extension = target === "firefox" ? "xpi" : "zip";
const outfile = path.join(artifactsDir, `atlas-${target}-${manifest.version}.${extension}`);
await rm(outfile, { force: true });

// manifest.json 必须在压缩包根目录，否则 Firefox 会判定包已损坏
const files = await listFiles(distDir);

/** Windows 没有 zip，但自带 bsdtar，可用它生成标准 zip */
async function compressWithTar() {
  await run("tar", ["-c", "--format=zip", "-f", outfile, "-C", distDir, ...files]);
}

try {
  await run("zip", ["-X", "-D", outfile, ...files], { cwd: distDir });
} catch (error) {
  if (error.code !== "ENOENT") throw error;

  try {
    await compressWithTar();
  } catch (tarError) {
    if (tarError.code === "ENOENT") {
      console.error("未找到 zip 或 tar 命令，请先安装 zip 后重试");
      process.exit(1);
    }
    throw tarError;
  }
}

console.log(`打包完成: ${outfile}`);
console.log(`  文件数: ${files.length}`);
