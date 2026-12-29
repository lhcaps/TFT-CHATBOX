"""Abstract ports (Protocols) separating domain/application from infrastructure adapters."""
from __future__ import annotations

from collections.abc import AsyncIterable
from typing import Any, Optional, Protocol


class KnowledgeGraphPort(Protocol):
    """Port for querying Set 19 entity stats, unlocks, and patch deltas."""

    def get(self) -> Any:
        ...

    def reload(self) -> Any:
        ...


class VectorRetrieverPort(Protocol):
    """Port for hybrid pgvector + FTS chunk retrieval."""

    async def retrieve(
        self,
        query: str,
        mode: str = "rag",
        top_k: int = 6,
        patch: Optional[str] = None,
        entity_filter: Optional[str] = None,
    ) -> list[dict[str, Any]]:
        ...


class LLMProviderPort(Protocol):
    """Port for local/remote LLM completion and embeddings."""

    async def generate_embedding(self, text: str) -> list[float]:
        ...

    async def generate_embeddings(self, texts: list[str]) -> list[list[float]]:
        ...

    async def stream_chat(
        self,
        messages: list[dict[str, Any]],
    ) -> AsyncIterable[dict[str, Any]]:
        ...
