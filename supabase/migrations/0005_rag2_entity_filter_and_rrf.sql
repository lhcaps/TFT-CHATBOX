-- ============================================
-- TFT Local Copilot - RAG 2.0 Entity Filter & RRF Hybrid Search
-- Migration: 0005_rag2_entity_filter_and_rrf.sql
-- Matches 0001_initial_schema.sql table `chunks` (id SERIAL/INT, embedding VECTOR(1024))
-- Aligned with qwen3-embedding:0.6b (1024 native dims)
-- ============================================

-- 1. Add generated column `entity_type` on `chunks` (idempotent)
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

CREATE INDEX IF NOT EXISTS idx_chunks_entity_type ON chunks (entity_type);

-- Ensure fts generated column and index exist
ALTER TABLE chunks
    ADD COLUMN IF NOT EXISTS fts tsvector
    GENERATED ALWAYS AS (to_tsvector('english', content)) STORED;

CREATE INDEX IF NOT EXISTS chunks_content_fts_idx ON chunks USING gin (fts);

-- 2. Drop legacy 4-arg overload so PostgREST/asyncpg resolves cleanly
DROP FUNCTION IF EXISTS hybrid_search_chunks_by_patch(vector, text, int, text);

-- 3. Supabase pgvector RRF hybrid search (full_text + semantic CTEs + FULL OUTER JOIN)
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
