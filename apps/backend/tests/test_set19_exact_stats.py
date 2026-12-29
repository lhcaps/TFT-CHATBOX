"""Strict data integrity tests for TFT Set 19: Prismatic Tour (Patch 19.2b)."""
from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = REPO_ROOT / "apps" / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.graph import knowledge_graph
from app.services.router import QueryRouter

PACK_PATH = BACKEND_ROOT / "data" / "tft_set19_patch19_2b_data_pack.json"
MECH_PATH = BACKEND_ROOT / "data" / "tft_set19_mechanics_19_2b.json"

# Riot CDragon intentionally leaves hp=None on untargetable/special-HP units
SPECIAL_NULL_HP_UNITS = {"sona", "tibbers", "locke", "shyvana"}


@pytest.fixture(scope="module")
def set19_pack():
    return json.loads(PACK_PATH.read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def set19_mech():
    return json.loads(MECH_PATH.read_text(encoding="utf-8"))


def test_roster_94_exact_cost_distribution_and_dual_akali(set19_pack):
    champs = set19_pack["champions"]
    assert len(champs) == 94
    dist = Counter(c["cost"] for c in champs)
    assert dict(sorted(dist.items())) == {1: 15, 2: 18, 3: 16, 4: 22, 5: 19, 7: 4}

    seven_costs = sorted(c["display_name"] for c in champs if c["cost"] == 7)
    assert seven_costs == ["Baron Nashor", "Rakan", "Smeech", "Sona"]

    akali_ids = sorted(c["id"] for c in champs if c["name"] == "Akali")
    assert akali_ids == ["akali_kda", "akali_true_damage"]


def test_zero_null_core_stats_across_all_94_units(set19_pack):
    for c in set19_pack["champions"]:
        st = c["stats"]
        for key in ("armor", "mr", "ad", "attackSpeed", "mana", "range"):
            assert st.get(key) is not None, f"{c['id']} missing {key}"
        if c["id"] not in SPECIAL_NULL_HP_UNITS:
            assert st.get("hp") is not None and st["hp"] > 0, f"{c['id']} invalid hp={st.get('hp')}"


def test_32_unlocks_and_5_prismatic_quests_map_to_graph(set19_mech):
    G = knowledge_graph.reload()
    unlocks = set19_mech["champion_unlocks"]
    assert len(unlocks) == 32
    for u in unlocks:
        assert u["id"] in G, f"Unlock {u['id']} missing from graph"
        assert G.nodes[u["id"]]["unlock"] is not None

    quests = set19_mech["prismatic_tour_quests"]
    assert len(quests) == 5
    assert {q["band"] for q in quests} == {"Heartsteel", "Ionic Spark", "K/DA", "Pentakill", "True Damage"}
    # Regression guard: Ionic Spark exists as BOTH a band trait and a craftable item
    assert G.nodes["ionic_spark"]["type"] == "trait"
    assert G.nodes["item_ionic_spark"]["type"] == "item"


def test_patch_19_2b_exact_cdragon_values(set19_pack):
    by_id = {c["id"]: c for c in set19_pack["champions"]}
    assert by_id["annie"]["ability"]["variables"]["ShieldAP"]["1"] == 300
    assert by_id["annie"]["ability"]["variables"]["ShieldAP"]["2"] == 350
    assert by_id["annie"]["ability"]["variables"]["ShieldAP"]["3"] == 475

    assert by_id["jax"]["ability"]["variables"]["APDamage"]["1"] == 190
    assert by_id["jax"]["ability"]["variables"]["APDamage"]["2"] == 285
    assert by_id["jax"]["ability"]["variables"]["APDamage"]["3"] == 450
    assert by_id["jax"]["ability"]["variables"]["EDM_APDamage"]["1"] == 42
    assert by_id["jax"]["ability"]["variables"]["EDM_APDamage"]["2"] == 63
    assert by_id["jax"]["ability"]["variables"]["EDM_APDamage"]["3"] == 100

    assert by_id["aphelios"]["stats"]["ad"] == 65
    assert by_id["dr_mundo"]["stats"]["armor"] == 65
    assert by_id["dr_mundo"]["stats"]["mr"] == 65
    assert by_id["baron_nashor"]["stats"]["hp"] == 2500
    assert by_id["baron_nashor"]["stats"]["ad"] == 140


@pytest.mark.asyncio
async def test_router_injects_exact_stats_and_patch_diff():
    router = QueryRouter()

    r1 = await router.route("What were Annie and Jax nerfed in patch 19.2b?", include_rag=False)
    assert r1.graph_data is not None
    ctx1 = r1.graph_data["exact_context"]
    assert "300/350/475" in ctx1
    assert "190/285/450" in ctx1
    assert "PATCH 19.2b" in ctx1

    r2 = await router.route("Baron Nashor stats and unlock condition", include_rag=False)
    assert r2.graph_data is not None
    ctx2 = r2.graph_data["exact_context"]
    assert "HP=2500" in ctx2
    assert "60,000" in ctx2
    assert "Mystical Instruments" in ctx2
