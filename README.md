# Helix Capital · Research Copilot

GitHub Pages 在线演示：

https://mike123922.github.io/helix-research-copilot/index.html

这是一个用于“开源创新思维”综合项目的财务研究与引用核验 MVP。页面中的公司、
财报数字和人员均为合成演示数据，不构成真实财报、投资研究或投资建议。

## 本次补齐内容

针对反馈中的“未见三任务交付物、模型接入只有 ollama/llama 线索”，项目新增：

1. **三任务交付台**
   - Task 01：依据材料回答问题，带来源并验证真实模型调用；
   - Task 02：生成一页研究底稿与核验清单；
   - Task 03：检查引用覆盖率、未披露项与投资建议边界。
2. **六框架实践**
   - LangChain：工具调用与删工具对照；
   - LangGraph：状态图、审核条件边、最多回炉 2 次；
   - LlamaIndex：带出处 RAG 与切分参数对照；
   - CrewAI：资料研究员、底稿撰稿员、合规审核员三角色；
   - Dify：开始 → 知识检索 → LLM → 直接回复；
   - LiteLLM：统一接口在 DeepSeek 与 Qwen 间切换。
3. **知识点与证据**
   - 框架分类、定位、选型原则、组合建议和 OpenRank 历史口径；
   - 六框架真实代码与运行说明；
   - 自动结构校验、安全扫描、本地 Qwen 真实调用记录和公网模型状态记录。

## 页面功能

- **登录与注册**：首次访问必须注册账号并登录；支持 CloudBase 跨设备同步，未配置时回退到当前浏览器本地演示账号。
- **三任务交付**：显式展示并下载三项统一任务交付物。
- **六框架与知识点**：点击六个框架查看步骤、三任务映射、代码与知识卡片。
- **带来源智能问答**：优先调用公网模型；服务不可用时明确切换为规则检索兜底，不冒充模型回答。
- **草稿核验工作台**：生成 6 条带来源的草稿并演示虚构数字注入拦截。
- **审批闭环与兜底**：四步审批流程和四类具名转人工。
- **合规红线与需求证据**：停止条件、数据边界和需求来源。

## 公开页面的模型调用

GitHub Pages 只能托管静态文件，不能运行 Python 框架或本机 Qwen 进程。

网页上的“智能问答/三任务交付”会尝试调用公开模型服务。当前服务若出现
限流、模型别名失效或网络错误，页面会：

1. 明确显示“规则检索兜底（云端模型不可用）”；
2. 按同一份材料和来源编号返回结果；
3. 不把兜底结果冒充为模型生成。

真实模型调用证据单独保存：

- `frameworks/evidence/local-model-call.json`：本地 Qwen2.5 真实调用，HTTP 200；
- `frameworks/evidence/public-model-status.json`：公网免费模型 2026-12-18 实测状态；
- `frameworks/evidence/validation-report.json`：六框架文件、语法、材料和安全扫描结果。

## 六框架运行

详细说明见 `frameworks/README.md`。简要步骤：

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r frameworks\requirements.txt
Copy-Item frameworks\.env.example frameworks\.env
```

在 `frameworks/.env` 中配置自己的 API Key。`.env` 已加入 `.gitignore`，
不要提交或截图泄露。

```powershell
python frameworks\01_langchain\langchain_agent.py
python frameworks\01_langchain\langchain_agent.py --without-tools
python frameworks\02_langgraph\langgraph_flow.py
python frameworks\03_llamaindex\llamaindex_rag.py
python frameworks\04_crewai\crewai_team.py
python frameworks\04_crewai\crewai_team.py --without-reviewer
python frameworks\06_litellm\litellm_demo.py --compare
python frameworks\validate_frameworks.py
```

Dify 使用 `frameworks/05_dify/dify_chatflow.yml`、`prompt.md` 与四节点配置说明。

## 跨设备登录配置

当前仓库的 `cloudbase-config.js` 默认 `envId` 为空，此时是“当前浏览器本地演示
模式”。要启用真正的跨设备同步：

1. 登录腾讯云开发控制台并创建 CloudBase 环境（建议地域上海）；
2. 在身份认证中启用邮箱密码注册/登录；
3. 复制环境 ID，写入 `cloudbase-config.js`：

```javascript
window.HELIX_CLOUDBASE_CONFIG = {
  envId: "你的环境-ID",
  region: "ap-shanghai",
};
```

4. 执行 `git push`，GitHub Pages 自动更新。

配置后，登录页和项目主页会加载 CloudBase Web SDK，账号与会话由云端保存：

- 在 A 设备注册，可在 B 设备使用同一邮箱和密码登录；
- 开启邮箱验证时，注册页会显示验证码输入框；
- 登录会话使用 CloudBase `persistence: "local"`，可在同一设备持久保存；
- 密码、验证码和会话均由 CloudBase 处理，前端不保存明文密码。

环境 ID 和 Web SDK 公开信息可以出现在前端；不要在前端放置 SecretId、SecretKey
或管理员密钥。

## 自动校验

```powershell
python frameworks\validate_frameworks.py
node frameworks\test_auth.mjs
```

2026-12-18 实测结果：六框架与安全校验 `11 / 11` 项通过，本地与 CloudBase
双模式登录测试 `13 / 13` 项通过，包含：

- 6 段合成材料与 5 条三任务问题；
- 六个框架文件存在、语法正确且包含真实框架导入或配置结构；
- 任务交付物和模型证据存在；
- 登录页、注册、PBKDF2 哈希、主页门禁、会话与退出入口存在；
- 本地注册、重复账号、错误密码、邮箱登录、会话和退出测试通过；
- CloudBase 初始化、跨设备注册参数、邮箱密码登录、会话恢复和云退出模拟通过；
- 未发现 `.env` 或疑似真实 API Key。

## 本地运行原 MVP 后端

仓库仍保留 Node 服务与本地模型代码，便于离线演示：

```powershell
npm install
npm run download:model
npm start
```

本机模型为 `Qwen2.5-0.5B-Instruct-Q4_K_M`。如果只使用 GitHub Pages，
无需安装 Node 依赖或模型文件。

## 更新 GitHub Pages

页面直接从 `main` 分支根目录的 `index.html` 发布。修改后执行：

```powershell
git add .
git commit -m "update project"
git push
```

GitHub Pages 会自动重新发布，网址保持不变。

## 已知边界

- GitHub Pages 不运行 Python 框架；六框架交付物以代码、配置、对照实验和自动校验形式提交。
- 普通用户没有提供模型 API Key 时，六个框架不会伪造在线运行日志。
- Pollinations 免费模型可能限流或变更模型别名，因此页面有明确标注的规则检索兜底。
- Dify 文件是课堂交付和节点对照配置草稿，不同 Dify 版本的导入字段可能略有差异。
- 附件的 OpenRank 数据按 2025 年 1–4 月口径引用，不冒充 2026 年实时榜单。
- 未填写 `cloudbase-config.js` 时，登录仍使用当前浏览器本地演示账号，不能跨设备同步。
