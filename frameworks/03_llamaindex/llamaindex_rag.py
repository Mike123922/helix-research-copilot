#!/usr/bin/env python3
"""LlamaIndex：把财报材料变成带出处的 RAG 知识库。"""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv
from llama_index.core import Settings, SimpleDirectoryReader, VectorStoreIndex
from llama_index.core.node_parser import SentenceSplitter
from llama_index.embeddings.huggingface import HuggingFaceEmbedding
from llama_index.llms.deepseek import DeepSeek

MODULE_DIR = Path(__file__).resolve().parent
FRAMEWORK_ROOT = MODULE_DIR.parent
load_dotenv(FRAMEWORK_ROOT / ".env")
load_dotenv(FRAMEWORK_ROOT.parent / ".env")

CHUNK_SIZE = int(os.getenv("CHUNK_SIZE", "300"))
Settings.llm = DeepSeek(
    model=os.getenv("DEEPSEEK_MODEL", "deepseek-chat"),
    temperature=0,
)
Settings.embed_model = HuggingFaceEmbedding(model_name="BAAI/bge-small-zh-v1.5")
Settings.node_parser = SentenceSplitter(
    chunk_size=CHUNK_SIZE,
    chunk_overlap=30,
)


def build_engine():
    # shortcut: 演示直接加载 6 段材料；接真实资料时替换为目录同步与增量索引
    docs = SimpleDirectoryReader(str(MODULE_DIR / "data")).load_data()
    index = VectorStoreIndex.from_documents(docs)
    return index.as_query_engine(similarity_top_k=3)


def main() -> None:
    engine = build_engine()
    questions = [
        "Q2 收入和同比增速分别是多少？",
        "资本开支的具体金额和全年指引是多少？",
    ]
    print("chunk_size =", CHUNK_SIZE)
    for question in questions:
        response = engine.query(question)
        print("问：", question)
        print("答：", response)
        print(
            "出处：",
            [node.node.get_content()[:60].replace("\n", " ") for node in response.source_nodes],
        )
        print("-" * 50)


if __name__ == "__main__":
    main()
