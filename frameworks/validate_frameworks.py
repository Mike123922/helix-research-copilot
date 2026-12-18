#!/usr/bin/env python3
"""六框架交付物与安全边界的无网络自动校验。"""

from __future__ import annotations

import csv
import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REPORT_PATH = ROOT / "evidence" / "validation-report.json"

CHECKS = [
    {
        "framework": "LangChain",
        "path": "01_langchain/langchain_agent.py",
        "tokens": ["site-packages-langchain", "@tool", "search_report", "create_agent", "ChatDeepSeek"],
    },
    {
        "framework": "LangGraph",
        "path": "02_langgraph/langgraph_flow.py",
        "tokens": ["StateGraph", "START", "END", "add_conditional_edges", "tries >= 2"],
    },
    {
        "framework": "LlamaIndex",
        "path": "03_llamaindex/llamaindex_rag.py",
        "tokens": ["SimpleDirectoryReader", "VectorStoreIndex", "SentenceSplitter", "source_nodes", "CHUNK_SIZE"],
    },
    {
        "framework": "CrewAI",
        "path": "04_crewai/crewai_team.py",
        "tokens": ["from crewai import Agent, Crew, Process, Task", "资料研究员", "底稿撰稿员", "合规审核员", "without-reviewer"],
    },
    {
        "framework": "Dify",
        "path": "05_dify/dify_chatflow.yml",
        "tokens": ["knowledge-retrieval", "llm", "answer", "Helix 财报研究与引用核验助手"],
    },
    {
        "framework": "LiteLLM",
        "path": "06_litellm/litellm_demo.py",
        "tokens": ["from litellm import completion", "MODEL_1", "MODEL_2", "deepseek/deepseek-chat", "dashscope/qwen-plus"],
    },
]


def check_python_syntax(path: Path) -> str | None:
    try:
        compile(path.read_text(encoding="utf-8"), str(path), "exec")
        return None
    except SyntaxError as error:
        return f"{error.__class__.__name__}: {error}"


def main() -> int:
    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "scope": "静态结构、Python 语法、三任务材料、安全边界与提交文件存在性校验",
        "not_claimed": [
            "未在无 API Key 环境中假装执行 LangChain/LangGraph/LlamaIndex/CrewAI/Dify/LiteLLM 在线推理",
            "本地真实模型调用证据与公网模型可用性状态分别单独保存",
        ],
        "checks": [],
    }

    failures: list[str] = []
    source_doc = json.loads((ROOT / "data" / "financial_sources.json").read_text(encoding="utf-8"))
    source_ids = {item["id"] for item in source_doc["sources"]}
    expected_ids = {f"P-{index:02d}" for index in range(1, 7)}
    data_ok = source_ids == expected_ids and len(source_doc.get("red_lines", [])) >= 4
    report["checks"].append(
        {
            "name": "financial_sources",
            "passed": data_ok,
            "detail": f"材料数={len(source_ids)}，红线数={len(source_doc.get('red_lines', []))}",
        }
    )
    if not data_ok:
        failures.append("financial_sources")

    with (ROOT / "data" / "test_questions.csv").open(encoding="utf-8", newline="") as handle:
        questions = list(csv.DictReader(handle))
    tasks = {row["task"] for row in questions}
    questions_ok = len(questions) >= 5 and tasks == {"Task 01", "Task 02", "Task 03"}
    report["checks"].append(
        {
            "name": "three_tasks_test_questions",
            "passed": questions_ok,
            "detail": f"问题数={len(questions)}，任务={sorted(tasks)}",
        }
    )
    if not questions_ok:
        failures.append("three_tasks_test_questions")

    auth_js = (ROOT.parent / "auth.js").read_text(encoding="utf-8") if (ROOT.parent / "auth.js").is_file() else ""
    login_html = (ROOT.parent / "login.html").read_text(encoding="utf-8") if (ROOT.parent / "login.html").is_file() else ""
    index_html = (ROOT.parent / "index.html").read_text(encoding="utf-8") if (ROOT.parent / "index.html").is_file() else ""
    cloudbase_config = (ROOT.parent / "cloudbase-config.js").read_text(encoding="utf-8") if (ROOT.parent / "cloudbase-config.js").is_file() else ""
    auth_ok = all(
        token in auth_js
        for token in [
            "PBKDF2",
            "localStorage",
            "sessionStorage",
            "registerAccount",
            "authenticate",
            "HELIX_CLOUDBASE_CONFIG",
            "signInWithPassword",
            "getSession",
            "verifyRegistration",
        ]
    ) and all(
        token in login_html
        for token in ["loginForm", "registerForm", "登录项目", "注册并进入项目", "cloudbase.full.js"]
    ) and all(
        token in index_html
        for token in ["HelixAuth.requireAuth", "btnLogout", "login.html", "cloudbase.full.js"]
    ) and all(
        token in cloudbase_config
        for token in ["HELIX_CLOUDBASE_CONFIG", "envId", "ap-shanghai"]
    )
    report["checks"].append(
        {
            "name": "login_and_registration",
            "passed": auth_ok,
            "detail": "本地演示注册、CloudBase 跨设备认证适配、邮箱验证、登录门禁与会话",
        }
    )
    if not auth_ok:
        failures.append("login_and_registration")

    for check in CHECKS:
        path = ROOT / check["path"]
        exists = path.is_file()
        content = path.read_text(encoding="utf-8") if exists else ""
        missing_tokens = []
        for token in check["tokens"]:
            probe = "langchain" if token == "site-packages-langchain" else token
            if probe not in content:
                missing_tokens.append(token)
        syntax_error = check_python_syntax(path) if exists and path.suffix == ".py" else None
        uses_framework = {
            "LangChain": "langchain" in content,
            "LangGraph": "langgraph" in content,
            "LlamaIndex": "llama_index" in content,
            "CrewAI": "crewai" in content,
            "Dify": "knowledge-retrieval" in content,
            "LiteLLM": "litellm" in content,
        }[check["framework"]]
        passed = exists and not missing_tokens and syntax_error is None and uses_framework
        report["checks"].append(
            {
                "name": check["framework"],
                "path": check["path"],
                "passed": passed,
                "exists": exists,
                "framework_import_or_schema": uses_framework,
                "missing_tokens": missing_tokens,
                "syntax_error": syntax_error,
            }
        )
        if not passed:
            failures.append(check["framework"])

    credential_hits = []
    secret_pattern = re.compile(r"sk-[A-Za-z0-9_-]{12,}")
    for path in ROOT.rglob("*"):
        if not path.is_file() or path == REPORT_PATH:
            continue
        if path.name not in {".env.example"} and path.suffix.lower() in {".py", ".md", ".yml", ".yaml", ".json", ".txt"}:
            text = path.read_text(encoding="utf-8", errors="ignore")
            if secret_pattern.search(text):
                credential_hits.append(str(path.relative_to(ROOT)))
    no_secrets = not (ROOT / ".env").exists() and not credential_hits
    report["checks"].append(
        {
            "name": "no_committed_credentials",
            "passed": no_secrets,
            "detail": "未发现 .env 或疑似真实 API Key",
            "credential_hits": credential_hits,
        }
    )
    if not no_secrets:
        failures.append("no_committed_credentials")

    required_deliverables = [
        ROOT.parent / "deliverables" / "三任务交付物.md",
        ROOT / "evidence" / "local-model-call.json",
        ROOT / "evidence" / "public-model-status.json",
        ROOT / "evidence" / "auth-test.json",
        ROOT / "evidence" / "实践记录表.csv",
        ROOT / "evidence" / "总小结.md",
        ROOT.parent / "login.html",
        ROOT.parent / "auth.js",
        ROOT.parent / "cloudbase-config.js",
    ]
    missing_deliverables = [
        str(path.relative_to(ROOT.parent)) for path in required_deliverables if not path.is_file()
    ]
    deliverables_ok = not missing_deliverables
    report["checks"].append(
        {
            "name": "required_deliverables",
            "passed": deliverables_ok,
            "missing": missing_deliverables,
        }
    )
    if not deliverables_ok:
        failures.append("required_deliverables")

    report["summary"] = {
        "total": len(report["checks"]),
        "passed": sum(1 for item in report["checks"] if item["passed"]),
        "failed": len(failures),
        "failures": failures,
    }
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report["summary"], ensure_ascii=False, indent=2))
    return 0 if not failures else 1


if __name__ == "__main__":
    raise SystemExit(main())
