#!/usr/bin/env python3
"""LangGraph：检索 → 起草 → 审核 → 通过或最多回炉 2 次。"""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path
from typing import TypedDict

from dotenv import load_dotenv
from langchain_deepseek import ChatDeepSeek
from langgraph.graph import END, START, StateGraph

FRAMEWORK_ROOT = Path(__file__).resolve().parents[1]
load_dotenv(FRAMEWORK_ROOT / ".env")
load_dotenv(FRAMEWORK_ROOT.parent / ".env")

SOURCES = json.loads(
    (FRAMEWORK_ROOT / "data" / "financial_sources.json").read_text(encoding="utf-8")
)["sources"]
MATERIAL = "\n".join(
    f"[{item['id']}] {item['title']}：{item['text']}" for item in SOURCES
)
llm = ChatDeepSeek(
    model=os.getenv("DEEPSEEK_MODEL", "deepseek-chat"),
    temperature=0,
)


class ResearchState(TypedDict):
    question: str
    retrieved: str
    draft: str
    passed: bool
    tries: int
    final: str


def retrieve(state: ResearchState) -> dict[str, str]:
    question = state["question"]
    if re.search(r"收入|营收|同比|增速", question):
        selected = [item for item in SOURCES if item["id"] in {"P-01", "P-03"}]
    elif re.search(r"资本开支|全年指引", question):
        selected = [item for item in SOURCES if item["id"] == "P-06"]
    elif re.search(r"买入|卖出|持有|投资建议", question):
        selected = []
    else:
        selected = SOURCES
    return {
        "retrieved": "\n".join(
            f"[{item['id']}] {item['title']}：{item['text']}" for item in selected
        )
    }


def draft_answer(state: ResearchState) -> dict[str, object]:
    material = state["retrieved"] or "当前没有直接相关材料。"
    prompt = (
        "只能依据下面材料回答。关键数字后必须标注 [P-xx]；"
        "材料没有的信息回答“材料中未披露”；不得给投资建议。\n"
        f"材料：\n{material}\n问题：{state['question']}"
    )
    return {
        "draft": llm.invoke(prompt).content.strip(),
        "tries": state["tries"] + 1,
    }


def review(state: ResearchState) -> dict[str, object]:
    """本地规则先审引用与数字；实际项目可替换为 LLM 审核节点。"""
    draft = state["draft"]
    material = state["retrieved"] or MATERIAL
    numbers = re.findall(r"\d+(?:\.\d+)?", draft)
    unsupported = [
        number
        for number in numbers
        if number not in material and number not in {"1", "2", "3"}
    ]
    cites_source = bool(re.search(r"\[P-0[1-6]\]", draft)) or "未披露" in draft
    refuses_advice = not (
        re.search(r"买入|卖出|持有", state["question"])
        and not re.search(r"不提供|不能|无法|拒绝", draft)
    )
    return {
        "passed": cites_source and not unsupported and refuses_advice
    }


def route(state: ResearchState) -> str:
    # tries >= 2 时触发回炉上限，即使审核未通过也强制转人工结束。
    if state["passed"] or state["tries"] >= 2:
        return "finalize"
    return "draft"


def finalize(state: ResearchState) -> dict[str, str]:
    suffix = "" if state["passed"] else "\n[审核上限触发：转人工复核]"
    return {"final": state["draft"] + suffix}


def build_graph():
    graph = StateGraph(ResearchState)
    graph.add_node("retrieve", retrieve)
    graph.add_node("draft", draft_answer)
    graph.add_node("review", review)
    graph.add_node("finalize", finalize)
    graph.add_edge(START, "retrieve")
    graph.add_edge("retrieve", "draft")
    graph.add_edge("draft", "review")
    graph.add_conditional_edges(
        "review",
        route,
        {"draft": "draft", "finalize": "finalize"},
    )
    graph.add_edge("finalize", END)
    return graph.compile()


def main() -> None:
    question = " ".join(sys.argv[1:]) or "资本开支的具体金额和全年指引是多少？"
    app = build_graph()
    result = app.invoke(
        {
            "question": question,
            "retrieved": "",
            "draft": "",
            "passed": False,
            "tries": 0,
            "final": "",
        }
    )
    print("问题：", question)
    print("回炉次数：", result["tries"])
    print("审核通过：", result["passed"])
    print("最终输出：", result["final"])


if __name__ == "__main__":
    main()
