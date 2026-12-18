import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");
const distDir = path.join(root, "dist");
const workerTemplatePath = path.join(root, "worker.mjs");
const workerOutputPath = path.join(distDir, "worker.mjs");

await fsp.mkdir(publicDir, { recursive: true });
await fsp.mkdir(distDir, { recursive: true });
await Promise.all([
  fsp.copyFile(path.join(root, "index.html"), path.join(publicDir, "index.html")),
  fsp.copyFile(path.join(root, "README.md"), path.join(publicDir, "README.md")),
]);

for (const filename of ["index.html", "README.md"]) {
  const filePath = path.join(publicDir, filename);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).size === 0) {
    throw new Error(`构建产物缺失：${filePath}`);
  }
}

const [workerTemplate, indexHtml, readme] = await Promise.all([
  fsp.readFile(workerTemplatePath, "utf8"),
  fsp.readFile(path.join(root, "index.html")),
  fsp.readFile(path.join(root, "README.md")),
]);
const worker = workerTemplate
  .replace("__INDEX_BASE64__", indexHtml.toString("base64"))
  .replace("__README_BASE64__", readme.toString("base64"));
if (worker.includes("__INDEX_BASE64__") || worker.includes("__README_BASE64__")) {
  throw new Error("Worker 模板占位符替换失败");
}
await fsp.writeFile(workerOutputPath, worker, "utf8");

console.log(`Cloudflare Worker 已生成：${workerOutputPath}`);
