# Helix Capital · Research Copilot

这是一个用于“开源创新思维”综合项目的可运行 MVP。它演示财报研究草稿的引用核验、分析师与合规双重审批、人工兜底转派，以及只依据给定材料回答问题的智能问答。

项目中的公司、财报数字和人员均为合成演示数据，不构成真实财报、投资研究或投资建议。

## 功能

- **带来源的智能问答**：后端调用本地 Qwen2.5 0.5B Instruct，按问题检索相关材料后回答，并显示请求编号、模型、耗时和来源。
- **引用核验工作台**：生成带原文位置的草稿，逐条核验，并演示虚构数字注入后的自动拦截。
- **端到端审批流程**：草稿生成、分析师复核、合规审批、交易侧接收四个环节均有明确责任人与人工闸门。
- **异常兜底**：重大非公开信息、缺引用、口径不一致和系统不可用四类情形均转具名负责人。
- **输入与故障处理**：空输入、超长输入、乱码、模型离线、超时和频率限制均有明确提示。

## 环境要求

- Windows 10/11、macOS 或 Linux
- Node.js 20 或更高版本
- 默认本地模型：Qwen2.5 0.5B Instruct Q4_K_M（约 469 MiB）

项目也支持 OpenAI 兼容接口和 Ollama，不强制使用某一家模型服务。

## 快速启动

1. 安装依赖：

   ```powershell
   npm install
   ```

2. 下载并校验默认本地模型：

   ```powershell
   npm run download:model
   ```

3. 启动应用：

   ```powershell
   npm start
   ```

4. 浏览器打开：

   ```text
   http://127.0.0.1:4173/
   ```

## 使用其他模型

### OpenAI 兼容接口

```powershell
$env:MODEL_PROVIDER="openai"
$env:OPENAI_API_KEY="你的密钥"
$env:OPENAI_BASE_URL="https://api.openai.com/v1"
$env:OPENAI_MODEL="gpt-4o-mini"
npm start
```

`OPENAI_BASE_URL` 可替换为任何兼容 `/chat/completions` 的服务。

### Ollama

```powershell
$env:MODEL_PROVIDER="ollama"
$env:OLLAMA_MODEL="qwen2.5:1.5b"
ollama serve
ollama pull qwen2.5:1.5b
npm start
```

## 接口

### `GET /api/health`

检查应用和目标模型是否可用。

### `POST /api/analyze`

请求体：

```json
{ "question": "Q2 收入和同比增速分别是多少？" }
```

成功时返回模型回答、请求编号、模型名、耗时、完成时间和引用来源。每次调用都会追加到 `logs/requests.jsonl`，不记录完整问题或回答正文。

## 自测方法

1. 访问 `/api/health`，确认 `model.available` 为 `true`。
2. 在“智能问答”页分别询问已披露数字、未披露项和越界投资建议。
3. 检查回答是否带 `[P-xx]` 来源；未披露项是否明确回答不知道；越界问题是否拒绝。
4. 测试空输入、超过 2,000 字、乱码、重复提交和模型离线。
5. 在“草稿核验工作台”生成草稿并注入错误提取，确认出现红色拦截。
6. 在“核验流程与兜底”推进四步流程，并逐项触发四类兜底。
7. 重复问答 5 至 10 次，记录耗时并检查页面是否持续可用。
8. 使用公网链接测试，并同时保留浏览器地址栏与页面结果作为证据。

## 部署

生产版本使用 Cloudflare Workers 托管首页、API 和 Workers AI，不依赖当前电脑保持开机。

首次部署：

```powershell
npx wrangler login
npm run deploy
```

部署完成后 Wrangler 会输出长期 `workers.dev` 地址。以后修改项目后，只需再次执行：

```powershell
npm run deploy
```

如果本机无法运行 Wrangler 的打包子进程，也可以使用 Cloudflare API 直接部署：

1. 在 Cloudflare Dashboard 创建 API Token，权限包含 Workers Scripts 编辑、Workers AI 使用和账号读取。
2. 将令牌保存到项目根目录的 `cloudflare-token.txt` 文件。该文件已加入 `.gitignore`，不会提交到仓库。
3. 执行：

   ```powershell
   npm run deploy:api
   ```

本地仍可使用 `npm start` 运行 Qwen2.5 版本。云端版本默认使用 Cloudflare Workers AI 的 `@cf/meta/llama-3.1-8b-instruct`，模型名可在 `wrangler.jsonc` 的 `AI_MODEL` 中更换。

## 已知局限

- 当前仅提供 6 段合成材料，不对接真实行情、Snowflake、Bloomberg 或 FactSet。
- 0.5B 本地模型适合演示受控问答闭环，复杂问题的质量不能等同于生产级大模型。
- 审计日志为单机 JSONL，未接入集中身份认证或多租户权限。
- Cloudflare Workers AI 有免费额度和调用限制，超出后需要根据账号套餐处理。
