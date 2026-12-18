import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const modelDir = path.join(projectRoot, "models");
const downloadDir = path.join(modelDir, ".download-qwen25");
const modelPath = path.join(modelDir, "Qwen2.5-0.5B-Instruct-Q4_K_M.gguf");
const temporaryModel = `${modelPath}.part`;
const totalBytes = 491_400_032;
const expectedSha256 = "74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db";
const chunkCount = 12;
const modelUrl =
  process.env.MODEL_DOWNLOAD_URL ||
  "https://modelscope.cn/models/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/master/qwen2.5-0.5b-instruct-q4_k_m.gguf";

async function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  for await (const chunk of fs.createReadStream(filePath)) hash.update(chunk);
  return hash.digest("hex");
}

async function downloadRange(index, start, end, attempt = 1) {
  const expectedBytes = end - start + 1;
  const destination = path.join(downloadDir, `chunk-${chunkCount}-${index}.bin`);
  if (fs.existsSync(destination) && (await fsp.stat(destination)).size === expectedBytes) {
    return destination;
  }

  try {
    const response = await fetch(modelUrl, {
      headers: { Range: `bytes=${start}-${end}` },
      signal: AbortSignal.timeout(300_000),
    });
    if (response.status !== 206) {
      throw new Error(`模型分片 ${index + 1} 返回 HTTP ${response.status}`);
    }
    const data = Buffer.from(await response.arrayBuffer());
    if (data.length !== expectedBytes) {
      throw new Error(`分片 ${index + 1} 大小不符：${data.length}/${expectedBytes}`);
    }
    await fsp.writeFile(destination, data);
    console.log(`模型分片 ${index + 1}/${chunkCount} 完成`);
    return destination;
  } catch (error) {
    if (attempt >= 4) throw error;
    await new Promise((resolve) => setTimeout(resolve, attempt * 2_000));
    return downloadRange(index, start, end, attempt + 1);
  }
}

await fsp.mkdir(downloadDir, { recursive: true });
if (fs.existsSync(modelPath) && (await sha256File(modelPath)) === expectedSha256) {
  console.log(`模型已存在并通过校验：${modelPath}`);
  process.exit(0);
}

const ranges = Array.from({ length: chunkCount }, (_, index) => ({
  index,
  start: Math.floor((totalBytes * index) / chunkCount),
  end: Math.floor((totalBytes * (index + 1)) / chunkCount) - 1,
}));

console.log("开始下载 Qwen2.5 0.5B Instruct（约 469 MiB）…");
const files = await Promise.all(
  ranges.map(({ index, start, end }) => downloadRange(index, start, end)),
);

const output = fs.createWriteStream(temporaryModel);
for (const file of files) {
  for await (const chunk of fs.createReadStream(file)) {
    if (!output.write(chunk)) {
      await new Promise((resolve) => output.once("drain", resolve));
    }
  }
}
await new Promise((resolve, reject) => {
  output.end(resolve);
  output.once("error", reject);
});

const actualSha256 = await sha256File(temporaryModel);
if (actualSha256 !== expectedSha256) {
  throw new Error(`合并后 SHA-256 校验失败：${actualSha256}`);
}
await fsp.rename(temporaryModel, modelPath);
console.log(`模型准备完成：${modelPath}`);
