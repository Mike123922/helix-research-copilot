import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const outputPath = path.join(root, "evidence", "public-model-status.json");
const prompt = [
  "你是只依据给定合成材料回答问题的财报研究助手。",
  "只能使用材料事实；关键数字后标注材料编号；没有就回答“材料中未披露”；不得提供买入或卖出建议。",
  "材料：",
  "[P-01] 2026 财年第二季度收入人民币 128.4 亿元，较上年同期增长 18.3%。",
  "问题：Q2 收入和同比增速分别是多少？",
  "请用中文简洁回答。",
].join("\n");

const started = Date.now();
const requestId = `EVIDENCE-${Date.now().toString(36).toUpperCase()}`;
const endpoint = `https://text.pollinations.ai/openai-fast/${encodeURIComponent(prompt)}`;
const response = await fetch(endpoint, {
  cache: "no-store",
  signal: AbortSignal.timeout(60_000),
});
const answer = (await response.text()).trim();
const record = {
  request_id: requestId,
  recorded_at: new Date().toISOString(),
  provider: "Pollinations Free LLM",
  model: "openai-fast",
  endpoint_template: "https://text.pollinations.ai/openai-fast/{prompt}",
  http_status: response.status,
  cors: response.headers.get("access-control-allow-origin"),
  duration_ms: Date.now() - started,
  question: "Q2 收入和同比增速分别是多少？",
  source_ids: ["P-01"],
  answer,
  checks: {
    contains_128_4: /128\.4/.test(answer),
    contains_18_3: /18\.3/.test(answer),
    contains_citation: /P-01/.test(answer),
    passed: response.ok && /128\.4/.test(answer) && /18\.3/.test(answer) && /P-01/.test(answer),
  },
};
record.service_available = record.checks.passed;

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(record, null, 2)}\n`, "utf8");
console.log(JSON.stringify(record, null, 2));
