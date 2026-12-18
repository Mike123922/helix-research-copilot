# 六框架财务研究实践

本目录把附件中的六个 2026 主流开源 LLM 框架映射到同一个金融研究任务：

1. **Task 01 资料问答**：回答只能从 6 段合成财报材料中查到的问题。
2. **Task 02 底稿生成**：生成一页研究底稿与待核验清单。
3. **Task 03 合规自查**：材料没有必须回答“未披露”，不编造，不给投资建议。

## 六个框架的交付文件

| 框架 | 交付文件 | 练习重点 |
| --- | --- | --- |
| LangChain | `01_langchain/langchain_agent.py` | 工具调用；`--without-tools` 做删工具对照 |
| LangGraph | `02_langgraph/langgraph_flow.py` | 状态图、条件边、最多回炉 2 次 |
| LlamaIndex | `03_llamaindex/llamaindex_rag.py` | 带出处 RAG；`CHUNK_SIZE=100/300/1200` 对照 |
| CrewAI | `04_crewai/crewai_team.py` | 三角色协作；`--without-reviewer` 做减员对照 |
| Dify | `05_dify/dify_chatflow.yml` | 开始 → 知识检索 → LLM → 直接回复 |
| LiteLLM | `06_litellm/litellm_demo.py` | 同一接口切换 DeepSeek 与 Qwen |

## 本地运行框架脚本

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r frameworks\requirements.txt
Copy-Item frameworks\.env.example frameworks\.env
```

编辑 `frameworks/.env` 填入自己的 API Key。不要提交 `.env`，也不要把 Key 截图发给别人。

示例：

```powershell
python frameworks\01_langchain\langchain_agent.py
python frameworks\01_langchain\langchain_agent.py --without-tools
python frameworks\02_langgraph\langgraph_flow.py
$env:CHUNK_SIZE="300"; python frameworks\03_llamaindex\llamaindex_rag.py
python frameworks\04_crewai\crewai_team.py
python frameworks\04_crewai\crewai_team.py --without-reviewer
python frameworks\06_litellm\litellm_demo.py --compare
```

Dify 是低代码平台交付，不在本地 Python 中模拟运行。配置步骤见
`05_dify/README.md`。

## 无密钥自动校验

```powershell
python frameworks\validate_frameworks.py
```

结果写入 `frameworks/evidence/validation-report.json`。它验证：

- 六个框架文件存在、语法正确、包含真实框架调用或配置结构；
- 三任务问题表和 6 段材料完整；
- 没有把 `.env` 或疑似真实 API Key 提交进仓库；
- 三任务交付物、真实模型调用证据、实践记录和总结均已提交。

登录注册自动测试：

```powershell
node frameworks\test_auth.mjs
```

结果写入 `frameworks/evidence/auth-test.json`，覆盖本地演示模式和 CloudBase
跨设备适配两套路径：用户名密码注册、重复账号、错误密码、登录、会话恢复、退出，以及
本地存储不含明文密码。

## 站点真实模型证据

GitHub Pages 不能运行 Python 包。公开网页会尝试调用 Pollinations 免费模型；
当公网模型服务返回限流、模型别名失效或网络错误时，页面会明确切换到“规则检索
兜底”，仍按同一份材料给出带出处结果，不冒充模型回答。

运行下面的命令可记录公网模型服务当前状态：

```powershell
node frameworks\run_live_evidence.mjs
```

输出位于 `frameworks/evidence/public-model-status.json`。本地模型启动后，可用
`node frameworks\capture_local_model_evidence.mjs` 生成
`frameworks/evidence/local-model-call.json`，保存真实 Qwen 请求编号、模型、
耗时、回答和来源。

## 诚实边界

自动校验不冒充六个框架已在本机完成在线推理。框架文件提供真实调用代码与
对照实验；没有 API Key 时会明确报错或提示配置 Key，不会生成假的运行日志。
