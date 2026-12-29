"""Unit tests for the Riot TFT-MATCH-V1 Dual-Region ETL pipeline, KG enrichment & snapshot hygiene."""
from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SCRIPTS_DIR = REPO_ROOT / "apps" / "backend" / "scripts"
BACKEND_ROOT = REPO_ROOT / "apps" / "backend"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from riot_match_pipeline import (
    aggregate_comp_stats,
    aggregate_unit_cooccurrence,
    aggregate_unit_item_stats_and_trios,
    build_snapshot,
    load_set19_api_maps,
    normalize_match,
)

FIXTURE_PATH = REPO_ROOT / "apps" / "backend" / "tests" / "fixtures" / "sample_match_v1.json"
MIGRATION_PATH = REPO_ROOT / "supabase" / "migrations" / "0006_tft_match_stats.sql"
META_SNAPSHOT_PATH = REPO_ROOT / "apps" / "frontend" / "public" / "data" / "challenger_meta_snapshot.json"


def test_migration_0006_schema_and_policy_comment():
    sql = MIGRATION_PATH.read_text(encoding="utf-8")
    assert "CREATE TABLE IF NOT EXISTS tft_matches" in sql
    assert "CREATE TABLE IF NOT EXISTS tft_comp_stats" in sql
    assert "Augment Statistics" in sql


def test_dual_region_aggregation_trios_and_cooccurrence():
    unit_map, item_map, trait_map, unit_traits = load_set19_api_maps()
    raw_matches = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    assert len(raw_matches) == 2

    raw_matches[0]["info"]["game_version"] = "TFT Unreal Version ?.?.?.?"
    raw_matches[0]["info"]["participants"][0]["augments"] = []
    raw_matches[0]["info"]["participants"][0]["traits"].insert(
        0, {"name": "DA_Malzahar19_UniqueTrait", "num_units": 1, "style": 4, "tier_current": 4}
    )

    norm_vn = normalize_match(raw_matches[0], unit_map, item_map, trait_map, platform="vn2")
    norm_kr = normalize_match(raw_matches[1], unit_map, item_map, trait_map, platform="kr")
    normalized = [norm_vn, norm_kr]

    assert norm_vn["patch"] == "19.2b (Set 19)"
    p0 = norm_vn["participants"][0]
    assert "uniquetrait" not in p0["comp_key"].lower()
    assert "composer" not in p0["comp_key"].lower()
    assert p0["augments_count"] == 0

    snap = build_snapshot(
        normalized,
        regions=["vn2", "kr"],
        unit_traits=unit_traits,
        mode="dry-run",
        min_sample=1,
        min_trio_sample=1,
        cooc_min_boards=1,
        cooc_min_pair=1,
    )
    assert snap["meta"]["region_counts"] == {"kr": 1, "vn2": 1}
    assert snap["meta"]["boards_parsed"] == 16
    assert len(snap["comp_stats"]) >= 2
    assert all("uniquetrait" not in s["comp_key"].lower() for s in snap["comp_stats"])

    u_stats, trios = aggregate_unit_item_stats_and_trios(normalized, min_sample=2, min_trio_sample=1)
    assert len(u_stats) >= 1
    first_u = next(iter(u_stats.values()))
    assert 0 < first_u["top_items"][0]["pick_rate"] <= 1.0
    assert isinstance(trios, dict)

    cooc = aggregate_unit_cooccurrence(normalized, unit_traits, min_top4_boards=1, min_pair_count=1)
    assert len(cooc) >= 1
    first_partner = next(iter(cooc.values()))[0]
    assert "is_cross_trait" in first_partner and 0 < first_partner["co_rate"] <= 1.0

    # Sample-size guard filters out low-sample clusters
    assert aggregate_comp_stats(normalized, min_sample=99) == []


def test_meta_snapshot_hygiene_and_graph_co_played_edges_if_present():
    if not META_SNAPSHOT_PATH.exists():
        return
    raw = META_SNAPSHOT_PATH.read_text(encoding="utf-8")
    assert len(raw.encode("utf-8")) <= 165_000, f"Snapshot too big: {len(raw.encode('utf-8'))} bytes"
    assert "RGAPI-" not in raw, "Found leaked Riot API key in snapshot!"
    assert "puuid" not in raw.lower(), "Found PUUID field in anonymized snapshot!"
    assert "riot_id" not in raw.lower() and "gamename" not in raw.lower()
    data = json.loads(raw)
    assert set(data["meta"]["regions"]).issuperset({"vn2", "kr"})
    assert data["meta"]["boards_parsed"] >= 100

    from app.graph import knowledge_graph
    G = knowledge_graph.reload()
    co_edges = [e for e in G.edges(data=True) if e[2].get("edge_type") == "CO_PLAYED_WITH"]
    assert len(co_edges) >= 10, f"Expected CO_PLAYED_WITH edges in KG, got {len(co_edges)}"
