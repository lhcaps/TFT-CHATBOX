"""Pure Pydantic & dataclass domain models for Hexline backend.

Zero imports from fastapi, starlette, httpx, asyncpg, supabase, networkx,
app.infrastructure, or app.presentation.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, field_validator

Mode = Literal["normal", "rag", "coach"]
Role = Literal["system", "user", "assistant", "tool"]
Lang = Literal["vi", "en"]

_SessionIdPattern = re.compile(r"^[a-zA-Z0-9_-]{8,64}$")


class QuerySource(str, Enum):
    GRAPH = "graph"
    RAG = "rag"
    METATFT = "metatft"


@dataclass
class RoutedQuery:
    """Result of query routing across knowledge graph and retrieval."""
    text: str
    sources: list[QuerySource]
    graph_data: Optional[dict[str, Any]] = None
    rag_chunks: list[dict[str, Any]] = field(default_factory=list)
    metatft_data: Optional[dict[str, Any]] = None
    attribution: list[str] = field(default_factory=list)


@dataclass
class RetrievedChunk:
    """A retrieved chunk from the vector database."""
    id: str
    content: str
    source: str
    metadata: dict[str, Any]
    similarity: float


class SessionCreate(BaseModel):
    """Request to create a new session."""
    title: Optional[str] = None
    mode: Mode = "normal"


class SessionOut(BaseModel):
    """Session response."""
    id: str
    title: Optional[str] = None
    mode: Mode


class MessageOut(BaseModel):
    """Message response."""
    role: Role
    content: str
    citations: list[dict[str, Any]] = Field(default_factory=list)


class ChatRequest(BaseModel):
    """Chat request (backward-compatible with legacy normal|rag|coach clients)."""
    session_id: Optional[str] = None
    message: str
    mode: Mode = "rag"
    top_k: int = Field(default=15, ge=1, le=50, description="Number of context chunks to retrieve (1-50)")
    patch: Optional[str] = None
    season: Optional[str] = None
    entity_filter: Optional[str] = Field(
        default=None,
        description="Filter chunks by entity type: 'champion', 'item', 'trait', 'augment', 'system'.",
    )
    board_context: Optional[dict[str, Any]] = Field(
        default=None,
        description="Optional structured live Builder + Match + Unlock snapshot for Local AI Coach.",
    )
    lang: Optional[Lang] = Field(
        default=None,
        description="Preferred response language ('vi' or 'en').",
    )
    image_base64: Optional[str] = Field(
        default=None,
        max_length=2_500_000,
        description="Optional downscaled JPEG/PNG base64 screenshot for manual post-game/VOD review.",
    )
    stream: bool = True

    @field_validator("session_id")
    @classmethod
    def session_id_format(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        if not _SessionIdPattern.match(v):
            raise ValueError("session_id must be 8-64 alphanumeric characters, hyphens, or underscores")
        return v


class SearchRequest(BaseModel):
    """Search request for RAG retrieval."""
    query: str
    top_k: int = Field(default=8, ge=1, le=50, description="Number of chunks to retrieve (1-50)")
    patch: Optional[str] = None


class ChunkResult(BaseModel):
    """Single retrieved chunk in a search result."""
    id: str
    source: str
    heading: str = ""
    text: str
    score: float


class SearchResult(BaseModel):
    """Response from the search endpoint."""
    query: str
    top_k: int
    patch: Optional[str] = None
    chunks: list[ChunkResult]
    count: int
