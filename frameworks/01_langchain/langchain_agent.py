#!/usr/bin/env python3
"""LangChain：把“查财报原文”封装成工具，再组装财务研究 Agent。"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.tools import tool
from langchain_deepseek import ChatDeepSeek

FRAMEWORK_ROOT = Path(__file__).resolve().parents[1]
load_dotenv(FRAMEWORK_ROOT / ".env")
load_dotenv(FRAMEWORK_ROOT.parent / ".env")

SOURCE_PAYLOAD = json.loads(
    (FRAMEWORK_ROOT / "data" / "financial_sources.json").read_text(encoding="utf-8")
)
SOURCES = SOURCE_PAYLOAD["sources"]


@tool
def search_report(keyword: str) -> str:
    """在 6 段合成财报材料中查找关键词，返回带来源编号的原文。"""
    terms = [term.strip() for term in keyword.replace("，", " ").split() if term.strip()]
    if not terms:
        return "材料中未披露"
    hits = [
        source
        for source in SOURCES
        if any(term in source["title"] or term in source["text"] for term in terms)
    ]
    if not hits:
        return "材料中未披露"
    return "\n".join(f"[{item['id']}] {item['title']}：{item['text']}" for item in hits)


def build_agent(use_tools: bool = True):
    """有工具时先查原文；tools=[] 用于删工具对照实验。"""
    model = ChatDeepSeek(
        model=os.getenv("DEEPSEEK_MODEL", "deepseek-chat"),
        temperature=0,
    )
    return create_agent(
        model=model,
        tools=[search_report] if use_tools else [],
        system_prompt=(
            "你是财报研究助手。只能依据 search_report 工具返回的原文回答，"
            "关键数字后必须标注 [P-xx]；查不到就回答“材料中未披露”；"
            "不提供买入、卖出、持有等投资建议。"
        ),
    )


def main() -> None:
    args = [arg for arg in sys.argv[1:] if not arg.startswith("--")]
    use_tools = "--without-tools" not in sys.argv
    question = " ".join(args) or "Q2 收入和同比增速分别是多少？资本开支披露了吗？"
    agent = build_agent(use_tools=use_tools)
    result = agent.invoke({"messages": [{"role": "user", "content": question}]})
    print("模式：", "带 search_report 工具" if use_tools else "删工具对照")
    print("问题：", question)
    print("回答：", result["messages"][-1].content)


if __name__ == "__main__":
    main()
