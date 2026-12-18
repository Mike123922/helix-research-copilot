import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tokenFile = path.join(root, ".cloudflare-token");
const plainTokenFile = path.join(root, "cloudflare-token.txt");
const scriptName = "helix-research-copilot";
const workerPath = path.join(root, "dist", "worker.mjs");
const apiBase = "https://api.cloudflare.com/client/v4";

function readTokenFile(filePath) {
  if (!fs.existsSync(filePath)) return "";
  return fs
    .readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line && !line.startsWith("#")) || "";
}

const token =
  process.env.CLOUDFLARE_API_TOKEN?.trim() ||
  readTokenFile(tokenFile) ||
  readTokenFile(plainTokenFile);

if (!token) {
  throw new Error(
    "缺少 Cloudflare API Token。请把令牌保存到项目根目录的 cloudflare-token.txt，或设置 CLOUDFLARE_API_TOKEN。",
  );
}
if (!fs.existsSync(workerPath)) {
  throw new Error("缺少 dist/worker.mjs，请先运行 npm run build:web。");
}

async function cloudflare(pathname, options = {}) {
  const response = await fetch(`${apiBase}${pathname}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...options.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) {
    const details = payload.errors?.map((error) => error.message).join("；");
    throw new Error(`Cloudflare API HTTP ${response.status}：${details || "未知错误"}`);
  }
  return payload.result;
}

const accounts = await cloudflare("/accounts?per_page=50");
const accountId =
  process.env.CLOUDFLARE_ACCOUNT_ID ||
  (accounts.length === 1 ? accounts[0].id : "");
if (!accountId) {
  throw new Error(
    `令牌可见账号数为 ${accounts.length}，请通过 CLOUDFLARE_ACCOUNT_ID 指定目标账号。`,
  );
}

const workerCode = fs.readFileSync(workerPath);
const metadata = {
  main_module: "worker.mjs",
  bindings: [{ type: "ai", name: "AI" }],
  compatibility_date: "2026-12-10",
};
const form = new FormData();
form.append(
  "metadata",
  new Blob([JSON.stringify(metadata)], { type: "application/json" }),
);
form.append(
  "worker.mjs",
  new Blob([workerCode], { type: "application/javascript+module" }),
  "worker.mjs",
);

console.log("上传 Cloudflare Worker…");
await cloudflare(`/accounts/${accountId}/workers/scripts/${scriptName}`, {
  method: "PUT",
  body: form,
});

await cloudflare(`/accounts/${accountId}/workers/scripts/${scriptName}/subdomain`, {
  method: "POST",
  body: JSON.stringify({ enabled: true, previews_enabled: false }),
});

const subdomain = await cloudflare(`/accounts/${accountId}/workers/subdomain`);
if (!subdomain?.subdomain) {
  throw new Error("账号尚未配置 workers.dev 子域，请在 Cloudflare Dashboard 完成一次设置。");
}

const url = `https://${scriptName}.${subdomain.subdomain}.workers.dev/`;
console.log(`部署完成：${url}`);

let health;
for (let attempt = 1; attempt <= 6; attempt += 1) {
  try {
    const response = await fetch(`${url}api/health`, {
      signal: AbortSignal.timeout(20_000),
    });
    if (response.ok) {
      health = await response.json();
      break;
    }
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 5_000));
}
if (!health) {
  throw new Error("Worker 已上传，但健康检查尚未通过，请稍后重新访问。");
}

console.log(JSON.stringify({ url, health }, null, 2));
