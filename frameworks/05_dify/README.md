# Dify Chatflow 配置说明

本项目提供四节点对话流草稿与提示词：

`开始 → 知识检索 → LLM → 直接回复`

1. 在 Dify 中创建“对话流（Chatflow）”。
2. 上传 `frameworks/data/financial_sources.txt` 作为知识库材料。
3. 配好 DeepSeek 对话模型与 Embedding 模型。
4. 按 `dify_chatflow.yml` 连接四个节点，并将 `prompt.md` 粘贴到 LLM 节点。
5. 发布后，公开测试地址为本项目 GitHub Pages：
   `https://mike123922.github.io/helix-research-copilot/index.html`

`dify_chatflow.yml` 是用于课堂交付和节点对照的配置草稿；不同 Dify 版本的导入字段可能略有差异，按 README 五个节点内容配置即可。
