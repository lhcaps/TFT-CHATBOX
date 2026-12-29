-- Riot Official TFT-MATCH-V1 ETL Schema Scaffold (Zero fabricated data).
--
-- POLICY NOTE:
-- Before exposing per-augment winrate / pickrate columns or endpoints publicly,
-- review Riot Games' current Developer Policy on TFT Augment Statistics.
-- This scaffold stores raw matches and aggregated composition stats only.

CREATE TABLE IF NOT EXISTS tft_matches (
    match_id TEXT PRIMARY KEY,
    patch TEXT NOT NULL,
    region TEXT NOT NULL,
    queue_id INT NOT NULL,
    game_datetime TIMESTAMPTZ,
    raw_participants_json JSONB NOT NULL,
    ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tft_matches_patch_region
    ON tft_matches (patch, region);

CREATE TABLE IF NOT EXISTS tft_comp_stats (
    id BIGSERIAL PRIMARY KEY,
    comp_key TEXT NOT NULL,
    patch TEXT NOT NULL,
    region TEXT NOT NULL,
    sample_size INT NOT NULL CHECK (sample_size >= 0),
    avg_placement NUMERIC(4, 2) NOT NULL,
    top4_rate NUMERIC(5, 4) NOT NULL,
    win_rate NUMERIC(5, 4) NOT NULL,
    top_items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (comp_key, patch, region)
);

CREATE INDEX IF NOT EXISTS idx_tft_comp_stats_lookup
    ON tft_comp_stats (patch, region, sample_size DESC);
