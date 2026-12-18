import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const outputPath = path.join(root, "evidence", "local-model-call.json");
const apiUrl = process.env.LOCAL_API_URL || "http://127.0.0.1:4173/api/analyze";
const started = Date.now();
const response = await fetch(apiUrl, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ question: "Q2 收入和同比增速分别是多少？" }),
  signal: AbortSignal.timeout(120_000),
});
const data = await response.json();
const record = {
  recorded_at: new Date().toISOString(),
  api_url: apiUrl,
  http_status: response.status,
  wall_ms: Date.now() - started,
  request_id: data.requestId,
  provider: data.provider,
  model: data.model,
  model_duration_ms: data.durationMs,
  question: "Q2 收入和同比增速分别是多少？",
  answer: data.answer,
  sources: data.sources,
  checks: {
    contains_128_4: /128\.4/.test(data.answer || ""),
    contains_18_3: /18\.3/.test(data.answer || ""),
    contains_citation: /P-01/.test(data.answer || ""),
    passed:
      response.ok &&
      /128\.4/.test(data.answer || "") &&
      /18\.3/.test(data.answer || "") &&
      /P-01/.test(data.answer || ""),
  },
};
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(record, null, 2)}\n`, "utf8");
console.log(JSON.stringify(record, null, 2));
if (!record.checks.passed) process.exitCode = 1;
