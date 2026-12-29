"""Unit tests for the Riot TFT-MATCH-V1 ETL pipeline & VN2 snapshot hygiene."""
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
    aggregate_unit_item_stats,
    load_set19_api_maps,
    normalize_match,
)

FIXTURE_PATH = REPO_ROOT / "apps" / "backend" / "tests" / "fixtures" / "sample_match_v1.json"
MIGRATION_PATH = REPO_ROOT / "supabase" / "migrations" / "0006_tft_match_stats.sql"
VN2_SNAPSHOT_PATH = REPO_ROOT / "apps" / "frontend" / "public" / "data" / "vn2_challenger_snapshot.json"


def test_migration_0006_schema_and_policy_comment():
    sql = MIGRATION_PATH.read_text(encoding="utf-8")
    assert "CREATE TABLE IF NOT EXISTS tft_matches" in sql
    assert "CREATE TABLE IF NOT EXISTS tft_comp_stats" in sql
    assert "Augment Statistics" in sql


def test_dry_run_canonical_normalization_and_unit_items():
    unit_map, item_map, trait_map = load_set19_api_maps()
    raw_matches = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    assert len(raw_matches) == 2

    # Inject placeholder game_version, solo artist unique trait, and empty augments
    raw_matches[0]["info"]["game_version"] = "TFT Unreal Version ?.?.?.?"
    raw_matches[0]["info"]["participants"][0]["augments"] = []
    raw_matches[0]["info"]["participants"][0]["traits"].insert(
        0, {"name": "DA_Malzahar19_UniqueTrait", "num_units": 1, "style": 4, "tier_current": 4}
    )

    normalized = [normalize_match(m, unit_map, item_map, trait_map) for m in raw_matches]
    assert sum(len(m["participants"]) for m in normalized) == 16
    assert normalized[0]["patch"] == "19.2b (Set 19)"

    p0 = normalized[0]["participants"][0]
    assert "uniquetrait" not in p0["comp_key"].lower()
    assert "composer" not in p0["comp_key"].lower()
    assert p0["augments_count"] == 0
    assert p0["units"][0]["unit_id"] in unit_map.values()

    all_item_ids = {iid for iid, _ in item_map.values()}
    assert all(iid in all_item_ids for iid in p0["items"])

    stats_all = aggregate_comp_stats(normalized, region="vn2", min_sample=1)
    assert len(stats_all) >= 2
    assert all("uniquetrait" not in s["comp_key"].lower() for s in stats_all)
    assert all(1.0 <= s["avg_placement"] <= 8.0 for s in stats_all)

    # unit_item_stats aggregates finished items cleanly
    u_stats = aggregate_unit_item_stats(normalized, min_sample=2)
    assert len(u_stats) >= 1
    first_u = next(iter(u_stats.values()))
    assert first_u["sample_size"] >= 2
    assert 0 < first_u["top_items"][0]["pick_rate"] <= 1.0

    # Sample-size guard filters out low-sample clusters
    assert aggregate_comp_stats(normalized, region="vn2", min_sample=99) == []


def test_vn2_snapshot_contains_no_secrets_or_puuids_if_present():
    if not VN2_SNAPSHOT_PATH.exists():
        return
    raw = VN2_SNAPSHOT_PATH.read_text(encoding="utf-8")
    assert "RGAPI-" not in raw, "Found leaked Riot API key in snapshot!"
    assert "puuid" not in raw.lower(), "Found PUUID field in anonymized snapshot!"
    data = json.loads(raw)
    assert data["region"] == "VN2"
    assert data["boards_parsed"] >= 0
