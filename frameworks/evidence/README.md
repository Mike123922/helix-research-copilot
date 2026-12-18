# 交付与验证证据说明

## 已执行

1. `python frameworks/validate_frameworks.py`
   - 校验 6 段合成材料、5 条三任务问题、六个框架文件存在性与 Python 语法。
   - 校验代码包含真实框架导入或配置结构。
   - 扫描 `.env` 和疑似真实 API Key，防止凭据提交。
   - 结果写入 `validation-report.json`。
2. `node frameworks/capture_local_model_evidence.mjs`
   - 向项目本地 Qwen2.5 服务发送真实问题。
   - 返回 128.4 亿元、18.3% 和 `[P-01]`。
   - 结果写入 `local-model-call.json`。
3. `node frameworks/run_live_evidence.mjs`
   - 检查公开网页所用 Pollinations 匿名模型当前状态。
   - 2026-12-18 实测模型别名返回 HTTP 400，如实写入 `public-model-status.json`。
   - 页面不会因此白屏，而是切换为明确标注的规则检索兜底。
4. `node frameworks/test_auth.mjs`
   - 测试用户名密码注册、重复账号、错误密码、登录、会话恢复和退出。
   - 验证浏览器存储只包含 PBKDF2 加盐哈希，不包含明文密码。
   - 确认认证过程不调用任何外部 API。
   - 结果写入 `auth-test.json`。

## 未冒充为已执行

- 六个 Python/低代码框架的真实在线推理需要用户自备 API Key、Embedding 模型或 Dify 账号。
- 自动校验只证明代码、配置、数据和安全边界完整，不把静态检查写成在线运行成功。
