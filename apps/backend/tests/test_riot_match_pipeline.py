"""Unit tests for the Riot TFT-MATCH-V1 ETL pipeline scaffold."""
from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SCRIPTS_DIR = REPO_ROOT / "apps" / "backend" / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from riot_match_pipeline import (
    aggregate_comp_stats,
    load_set19_api_maps,
    normalize_match,
)

FIXTURE_PATH = REPO_ROOT / "apps" / "backend" / "tests" / "fixtures" / "sample_match_v1.json"
MIGRATION_PATH = REPO_ROOT / "supabase" / "migrations" / "0006_tft_match_stats.sql"


def test_migration_0006_schema_and_policy_comment():
    sql = MIGRATION_PATH.read_text(encoding="utf-8")
    assert "CREATE TABLE IF NOT EXISTS tft_matches" in sql
    assert "CREATE TABLE IF NOT EXISTS tft_comp_stats" in sql
    assert "Augment Statistics" in sql


def test_dry_run_normalization_and_aggregation():
    unit_map, item_map = load_set19_api_maps()
    raw_matches = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    assert len(raw_matches) == 2

    normalized = [normalize_match(m, unit_map, item_map) for m in raw_matches]
    assert sum(len(m["participants"]) for m in normalized) == 16

    # First participant of match 1 should map Annie & Adaptive Helm cleanly
    p0 = normalized[0]["participants"][0]
    assert p0["units"][0]["unit_id"] in unit_map.values()
    assert len(p0["items"]) >= 1
    assert all(iid in item_map.values() for iid in p0["items"])

    stats_all = aggregate_comp_stats(normalized, region="vn2", min_sample=1)
    assert len(stats_all) >= 2
    top = stats_all[0]
    assert top["region"] == "vn2"
    assert top["sample_size"] >= 2
    assert 1.0 <= top["avg_placement"] <= 8.0
    assert 0.0 <= top["top4_rate"] <= 1.0
    assert 0.0 <= top["win_rate"] <= 1.0

    # Sample-size guard filters out low-sample clusters
    stats_guarded = aggregate_comp_stats(normalized, region="vn2", min_sample=99)
    assert stats_guarded == []
