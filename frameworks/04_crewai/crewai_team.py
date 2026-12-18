#!/usr/bin/env python3
"""CrewAI：资料研究员 → 底稿撰稿员 → 合规审核员。"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from crewai import Agent, Crew, Process, Task, LLM

FRAMEWORK_ROOT = Path(__file__).resolve().parents[1]
load_dotenv(FRAMEWORK_ROOT / ".env")
load_dotenv(FRAMEWORK_ROOT.parent / ".env")

payload = json.loads(
    (FRAMEWORK_ROOT / "data" / "financial_sources.json").read_text(encoding="utf-8")
)
DOC = "\n".join(
    f"[{item['id']}] {item['title']}：{item['text']}"
    for item in payload["sources"]
)

llm = LLM(
    model=os.getenv("CREWAI_MODEL", "deepseek/deepseek-chat"),
    temperature=0,
)

researcher = Agent(
    role="资料研究员",
    goal="只从财报原文提取事实，给每个数字标注 [P-xx]，不添加任何原文没有的内容",
    backstory="严谨的金融研究助理，只认材料原文。",
    llm=llm,
    allow_delegation=False,
    verbose=True,
)

writer = Agent(
    role="底稿撰稿员",
    goal="把事实清单整理成一页研究底稿与待核验清单",
    backstory="擅长把分散数据整理成分析师可复核的结构化底稿。",
    llm=llm,
    allow_delegation=False,
    verbose=True,
)

reviewer = Agent(
    role="合规审核员",
    goal="逐句检查来源，删除所有材料中不存在的数字和投资建议，发现越界立即拦截",
    backstory="独立的合规复核人，专抓幻觉和不存在的披露信息。",
    llm=llm,
    allow_delegation=False,
    verbose=True,
)


def build_crew(include_reviewer: bool = True) -> Crew:
    t1 = Task(
        description=(
            "根据材料列出与收入、毛利率、收入指引、现金流、研发、未披露项有关的事实。"
            "每个事实必须带 [P-xx]；材料没有的写“材料中未披露”。\n材料原文：\n" + DOC
        ),
        expected_output="带来源编号的事实清单",
        agent=researcher,
    )
    t2 = Task(
        description="根据事实清单写一页研究底稿与待核验清单，禁止买入/卖出建议。",
        expected_output="一页研究底稿与核验清单",
        agent=writer,
    )
    if include_reviewer:
        t3 = Task(
            description="逐条审核底稿：数字是否有原文、未披露项是否留空、是否出现投资建议。",
            expected_output="审核后的最终底稿和风险提示",
            agent=reviewer,
        )
        return Crew(
            agents=[researcher, writer, reviewer],
            tasks=[t1, t2, t3],
            process=Process.sequential,
            verbose=True,
        )
    return Crew(
        agents=[researcher, writer],
        tasks=[t1, t2],
        process=Process.sequential,
        verbose=True,
    )


def main() -> None:
    without_reviewer = "--without-reviewer" in sys.argv
    crew = build_crew(include_reviewer=not without_reviewer)
    print("模式：", "减员对照（无合规审核员）" if without_reviewer else "三人完整版")
    print(crew.kickoff())


if __name__ == "__main__":
    main()
