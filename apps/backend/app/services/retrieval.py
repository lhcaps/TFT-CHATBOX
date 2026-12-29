"""RAG retrieval service using hybrid search (semantic + full-text)."""
from __future__ import annotations

import json
import logging

from app.config import settings
from app.db import get_pool
from app.services.cache import CacheEntry, embedding_cache
from app.services.ollama import OllamaService, RetrievedChunk, ollama

logger = logging.getLogger(__name__)

# Embedding dimensions used in the database (HNSW index limit = 2000)
DB_EMBEDDING_DIMS = min(settings.ollama_embedding_dims, 1024)

# ─── Database Schema Migration (idempotent) ───────────────────────────────────
_MIGRATION_SQL = """
-- Add entity_type as a generated column from metadata JSONB (RAG2-01)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'chunks'
          AND column_name = 'entity_type'
    ) THEN
        ALTER TABLE chunks
        ADD COLUMN entity_type TEXT
        GENERATED ALWAYS AS (metadata->>'entity_type') STORED;
    END IF;
END
$$;

-- Create index for fast entity type filtering (RAG2-01)
CREATE INDEX IF NOT EXISTS idx_chunks_entity_type ON chunks (entity_type);

-- Ensure fts generated column and index exist
ALTER TABLE chunks
    ADD COLUMN IF NOT EXISTS fts tsvector
    GENERATED ALWAYS AS (to_tsvector('english', content)) STORED;

CREATE INDEX IF NOT EXISTS chunks_content_fts_idx ON chunks USING gin (fts);

-- Drop legacy 4-arg overload so resolution is unambiguous
DROP FUNCTION IF EXISTS hybrid_search_chunks_by_patch(vector, text, int, text);

-- Official Supabase pgvector RRF pattern: full_text CTE + semantic CTE + FULL OUTER JOIN
CREATE OR REPLACE FUNCTION hybrid_search_chunks_by_patch(
    query_embedding VECTOR(1024),
    query_text TEXT,
    top_k INT DEFAULT 6,
    patch_filter TEXT DEFAULT NULL,
    entity_filter TEXT DEFAULT NULL,
    full_text_weight FLOAT DEFAULT 1.0,
    semantic_weight FLOAT DEFAULT 1.5,
    rrf_k INT DEFAULT 50
)
RETURNS TABLE (
    id INT,
    content TEXT,
    source VARCHAR(255),
    metadata JSONB,
    similarity FLOAT
)
LANGUAGE sql
STABLE
AS $$
WITH full_text AS (
    SELECT
        c.id,
        ROW_NUMBER() OVER (
            ORDER BY ts_rank_cd(c.fts, websearch_to_tsquery('english', query_text)) DESC
        ) AS rank_ix
    FROM chunks c
    WHERE c.fts @@ websearch_to_tsquery('english', query_text)
      AND (patch_filter IS NULL OR c.metadata->>'patch' = patch_filter)
      AND (entity_filter IS NULL OR c.entity_type = entity_filter)
    LIMIT LEAST(GREATEST(top_k, 1), 50) * 2
),
semantic AS (
    SELECT
        c.id,
        ROW_NUMBER() OVER (
            ORDER BY c.embedding <=> query_embedding ASC
        ) AS rank_ix
    FROM chunks c
    WHERE c.embedding IS NOT NULL
      AND (patch_filter IS NULL OR c.metadata->>'patch' = patch_filter)
      AND (entity_filter IS NULL OR c.entity_type = entity_filter)
    LIMIT LEAST(GREATEST(top_k, 1), 50) * 2
)
SELECT
    c.id,
    c.content,
    c.source,
    c.metadata,
    (
        COALESCE(1.0 / (rrf_k + ft.rank_ix), 0.0) * full_text_weight +
        COALESCE(1.0 / (rrf_k + sem.rank_ix), 0.0) * semantic_weight
    )::FLOAT AS similarity
FROM full_text ft
FULL OUTER JOIN semantic sem ON ft.id = sem.id
JOIN chunks c ON c.id = COALESCE(ft.id, sem.id)
ORDER BY similarity DESC
LIMIT LEAST(GREATEST(top_k, 1), 50);
$$;
"""

_schema_ensured = False


async def _ensure_schema(pool) -> None:
    """Run schema migrations idempotently at most once per process."""
    global _schema_ensured
    if _schema_ensured:
        return
    try:
        async with pool.acquire() as conn:
            await conn.execute(_MIGRATION_SQL)
        _schema_ensured = True
        logger.info("RAG2-01 schema migration: entity_type column + hybrid_search_chunks_by_patch(RRF) applied")
    except Exception as e:
        logger.warning(f"RAG2-01 schema migration: {e}")


async def retrieve_chunks(
    query: str,
    mode: str = "rag",
    top_k: int = 6,
    patch: str | None = None,
    entity_filter: str | None = None,  # RAG2-01
) -> list[dict]:
    """Retrieve relevant chunks using hybrid search with optional entity filtering.

    Args:
        query: Search query text.
        mode: Search mode (normal, rag, coach). Used for cache key.
        top_k: Number of chunks to return (default 6).
        patch: Optional patch version to filter by (e.g. "17.1"). If None, searches all patches.
        entity_filter: Optional entity type to filter by (e.g. "champion", "item", "trait").
                      If None, returns all entity types. Per RAG2-01.
    """
    pool = await get_pool()

    # Ensure schema is up to date (idempotent, runs once)
    await _ensure_schema(pool)

    # Check cache first (cache key includes entity_filter)
    cached = embedding_cache.get(query, mode, patch, entity_filter)
    if cached is not None:
        return [
            {
                "id": str(chunk.id),
                "content": chunk.content,
                "source": chunk.source,
                "metadata": chunk.metadata or {},
                "score": chunk.similarity,
            }
            for chunk in cached.chunks[:top_k]
        ]

    # Cache miss — generate embedding and run search
    raw_embedding = await ollama.generate_embedding(query)
    embedding = raw_embedding[:DB_EMBEDDING_DIMS]

    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT
                id,
                content,
                source,
                metadata,
                similarity
            FROM hybrid_search_chunks_by_patch($1::vector, $2, $3, $4, $5)
            """,
            json.dumps(embedding),
            query,
            top_k,
            patch,
            entity_filter,  # RAG2-01
        )

    # Convert to dicts for reranking (RAG2-02)
    chunks_dicts = [
        {
            "id": str(row["id"]),
            "content": row["content"],
            "source": row["source"],
            "metadata": json.loads(row["metadata"]) if isinstance(row["metadata"], str) else (row["metadata"] or {}),
            "score": float(row["similarity"]) if row["similarity"] is not None else 0.0,
        }
        for row in rows
    ]

    # Apply multi-factor reranking (RAG2-02)
    from app.services.ranking import rerank_chunks
    reranked = rerank_chunks(chunks_dicts, query=query)

    # Slice to top_k after reranking
    reranked = reranked[:top_k]

    # Store in cache (store full result, slice on retrieval)
    retrieved = [
        RetrievedChunk(
            id=chunk["id"],
            content=chunk["content"],
            source=chunk["source"],
            metadata=chunk["metadata"],
            similarity=chunk["score"],
        )
        for chunk in reranked
    ]
    embedding_cache.set(query, mode, patch, entity_filter, CacheEntry(embedding=embedding, chunks=retrieved))

    return reranked
