#!/usr/bin/env python3
"""LiteLLM：统一接口调用模型，换厂商只改模型参数。"""

from __future__ import annotations

import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from litellm import completion

FRAMEWORK_ROOT = Path(__file__).resolve().parents[1]
load_dotenv(FRAMEWORK_ROOT / ".env")
load_dotenv(FRAMEWORK_ROOT.parent / ".env")

MODEL_1 = os.getenv("MODEL_1", "deepseek/deepseek-chat")
MODEL_2 = os.getenv("MODEL_2", "dashscope/qwen-plus")
PROMPT = (
    "你是财报研究助手。只依据材料回答：Q2 收入 128.4 亿元，同比 18.3%；"
    "资本开支未披露。请用一句话回答 Q2 收入及同比，并标注 [P-01]。"
)


def call(model: str) -> None:
    response = completion(
        model=model,
        messages=[{"role": "user", "content": PROMPT}],
        temperature=0,
    )
    print("模型：", model)
    print("回答：", response.choices[0].message.content)
    print("本次用量：", getattr(response, "usage", None))


def main() -> None:
    models = [MODEL_1, MODEL_2] if "--compare" in sys.argv else [MODEL_1]
    for model in models:
        try:
            call(model)
        except Exception as error:
            print(f"模型 {model} 调用失败：{type(error).__name__}: {error}")
            print("请检查 .env 中的服务 Key，或在课堂环境中使用有权限的模型。")


if __name__ == "__main__":
    main()
