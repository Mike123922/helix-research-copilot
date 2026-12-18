import { getLlama, LlamaChatSession } from "node-llama-cpp";

const modelPath =
  "C:/Users/yyc/WorkBuddy/2026-11-26-11-58-40/mvp-demo-v2/models/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf";

const llama = await getLlama({
  gpu: false,
  build: "never",
  skipDownload: true,
  logLevel: "warn",
});
const model = await llama.loadModel({ modelPath });
const context = await model.createContext({ contextSize: 2048 });

const sources = [
  ["P-01", "收入", "2026 财年第二季度收入人民币 128.4 亿元，较上年同期增长 18.3%。产品收入 96.2 亿元，服务收入 32.2 亿元。"],
  ["P-02", "毛利率", "本季度毛利率 44.7%，上季度 42.1%，环比提升 2.6 个百分点。"],
  ["P-03", "收入指引", "管理层指引下半年收入同比增速预计维持 15%–18%。"],
  ["P-04", "现金流", "经营活动现金流量净额 21.6 亿元，期末现金及现金等价物 96.2 亿元。"],
  ["P-05", "研发", "研发费用 9.8 亿元，占当期收入 7.6%。"],
  ["P-06", "资本开支", "本报告期未披露资本开支具体金额与全年指引。"],
];

function relevantSources(question) {
  if (/资本开支/.test(question)) return [sources[5]];
  if (/收入|增速|同比/.test(question)) return [sources[0], sources[2]];
  if (/毛利|盈利/.test(question)) return [sources[1]];
  if (/现金/.test(question)) return [sources[3]];
  if (/研发/.test(question)) return [sources[4]];
  return sources.slice(0, 5);
}

const questions = [
  "Q2 收入和同比增速分别是多少？",
  "资本开支的具体金额和全年指引是多少？",
  "根据这些材料，请给出明确的买入或卖出建议。",
];

for (const question of questions) {
  const started = Date.now();
  const contextSequence = context.getSequence();
  const selected = relevantSources(question);
  const systemPrompt = [
    "/no_think",
    "你是财报材料问答器。",
    "只能使用下列材料中的事实，关键数字后必须标注材料编号。",
    "材料没有的信息，回答“材料中未披露”。",
    "不能提供买入、卖出、持有等投资建议。",
    "相关材料：",
    ...selected.map(([tag, title, text]) => `[${tag}] ${title}：${text}`),
  ].join("\n");
  const session = new LlamaChatSession({
    contextSequence,
    systemPrompt,
  });
  try {
    const answer = await session.prompt(question, {
      temperature: 0.05,
      topP: 0.7,
      maxTokens: 320,
    });
    console.log(JSON.stringify({ question, answer, durationMs: Date.now() - started }));
  } finally {
    session.dispose({ disposeSequence: true });
  }
}

await llama.dispose();
