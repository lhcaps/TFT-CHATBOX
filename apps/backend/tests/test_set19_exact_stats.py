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


FULL_DEMO_JSON = REPO_ROOT / "apps" / "frontend" / "public" / "data" / "set19_full_demo.json"


@pytest.fixture(scope="module")
def full_demo():
    assert FULL_DEMO_JSON.exists(), f"Missing {FULL_DEMO_JSON}; run export_demo_index.py"
    return json.loads(FULL_DEMO_JSON.read_text(encoding="utf-8"))


def test_full_demo_counts_and_bilingual_coverage(full_demo):
    assert len(full_demo["champions"]) == 94
    assert len(full_demo["traits"]) == 50
    assert len(full_demo["items"]) == 158
    assert len(full_demo["augments"]) == 391
    assert len(full_demo["prismaticQuests"]) == 5
    assert sum(1 for c in full_demo["champions"] if "unlock" in c) == 32

    tier_dist = Counter(i["tier"] for i in full_demo["items"])
    assert dict(tier_dist) == {
        "component": 10,
        "combined": 52,
        "radiant": 44,
        "artifact": 31,
        "emblem": 21,
    }

    for key in ("champions", "traits", "items", "augments"):
        coll = full_demo[key]
        cov = sum(1 for x in coll if x.get("viName")) / len(coll)
        assert cov > 0.95, f"{key} viName coverage too low: {cov:.2%}"


def test_full_demo_zero_template_leaks_and_relations(full_demo):
    import re
    raw = FULL_DEMO_JSON.read_text(encoding="utf-8")
    assert not re.search(r"@[^@\s\"]+@", raw), "Unresolved @var@ placeholder found"
    assert not re.search(r"%i:[^%\s\"]+%", raw, re.IGNORECASE), "Unresolved %i:...% token found"
    assert not re.search(r"<br\s*/?>", raw, re.IGNORECASE), "Raw <br> tag found"
    assert "—" not in raw, "Em-dash found in demo JSON"

    champs = {c["id"]: c for c in full_demo["champions"]}
    assert [u["id"] for u in champs["malzahar"].get("unlocksUnits", [])] == ["baron_nashor"]
    assert set(u["id"] for u in champs["xayah"].get("unlocksUnits", [])) == {"wukong", "janna", "lee_sin"}
    assert [u["id"] for u in champs["annie"].get("unlocksUnits", [])] == ["tibbers"]
    assert [u["id"] for u in champs["ziggs"].get("unlocksUnits", [])] == ["kobuko"]

    # 3 special traits (mystical_instrument, rising_star, superstar) are shop/augment traits with no fixed unit
    special_empty_traits = {"mystical_instrument", "rising_star", "superstar"}
    for t in full_demo["traits"]:
        assert isinstance(t.get("units"), list), f"Trait {t['id']} missing roster list"
        if t["id"] not in special_empty_traits:
            assert len(t["units"]) >= 1, f"Trait {t['id']} missing roster"
        assert isinstance(t.get("effects"), list), f"Trait {t['id']} missing effects"

    items = {i["id"]: i for i in full_demo["items"]}
    bow = items["recurve_bow"]
    assert len(bow.get("crafts", [])) >= 8
    assert any("Guinsoo" in x["name"] for x in bow["crafts"])

    emblems = [i for i in full_demo["items"] if i["tier"] == "emblem"]
    assert all(e.get("grantsTraitId") for e in emblems)

    for sample in (champs["baron_nashor"], items["adaptive_helm"], full_demo["traits"][0], full_demo["augments"][0]):
        ic = sample["icon"]
        clean_ic = ic.split("?", 1)[0]
        assert (clean_ic.startswith("/icons/") and clean_ic.endswith(".webp")) or (
            ic.startswith("https://raw.communitydragon.org/latest/game/") and ic.endswith(".png")
        ), f"Unexpected icon URL: {ic}"


def test_local_webp_icons_exist_and_valid(full_demo):
    from PIL import Image

    public_dir = REPO_ROOT / "apps" / "frontend" / "public"

    def assert_webp(icon_path: str, label: str, min_dim: int) -> None:
        clean_path = icon_path.split("?", 1)[0]
        assert clean_path.startswith("/icons/") and clean_path.endswith(".webp"), f"{label} not local WebP: {icon_path}"
        fp = public_dir / clean_path.lstrip("/")
        assert fp.exists() and fp.stat().st_size > 16, f"Missing/empty WebP for {label}: {fp}"
        head = fp.read_bytes()[:12]
        assert head[:4] == b"RIFF" and head[8:12] == b"WEBP", f"Invalid WebP header for {label}: {fp}"
        with Image.open(fp) as im:
            w, h = im.size
            assert w >= min_dim and h >= min_dim, f"{label} too small: {w}x{h} < {min_dim}"

    assert len(full_demo["champions"]) == 94
    for c in full_demo["champions"]:
        assert_webp(c["icon"], f"champion:{c['id']}", 128)

    assert len(full_demo["traits"]) == 50
    for t in full_demo["traits"]:
        assert_webp(t["icon"], f"trait:{t['id']}", 64)

    assert len(full_demo["items"]) == 158
    for i in full_demo["items"]:
        assert_webp(i["icon"], f"item:{i['id']}", 96)

    featured = [a for a in full_demo["augments"] if a.get("isPrismaticTour") or a.get("isHero")]
    assert len(featured) == 16
    for a in featured:
        assert_webp(a["icon"], f"augment:{a['id']}", 96)


def test_builder_playbooks_and_slam_ids_exist_in_full_demo(full_demo):
    import re

    champ_ids = {c["id"] for c in full_demo["champions"]}
    item_ids = {i["id"] for i in full_demo["items"]}
    trait_ids = {t["id"] for t in full_demo["traits"]}

    pb_src = (REPO_ROOT / "apps" / "frontend" / "src" / "domain" / "rules" / "set19Playbooks.ts").read_text(encoding="utf-8")
    rules_src = (REPO_ROOT / "apps" / "frontend" / "src" / "domain" / "rules" / "boardRules.ts").read_text(encoding="utf-8")
    slam_src = (REPO_ROOT / "apps" / "frontend" / "src" / "domain" / "rules" / "itemSlamEngine.ts").read_text(encoding="utf-8")

    # Assert every unitId / carryId exists in 94 Set 19 champions
    for m in re.finditer(r"(?:unitId|carryId):\s*'([^']+)'", pb_src):
        uid = m.group(1)
        assert uid in champ_ids, f"Broken unitId '{uid}' in set19Playbooks.ts"

    # Assert every coreTraits entry exists in 50 Set 19 traits
    for block in re.findall(r"coreTraits:\s*\[([^\]]+)\]", pb_src):
        for tid in re.findall(r"'([^']+)'", block):
            assert tid in trait_ids, f"Broken traitId '{tid}' in set19Playbooks.ts"

    # Assert every item ID in playbooks, recommended items, boardRules utility fixes, and slam engine
    for block in re.findall(r"(?:coreItemIds|items):\s*\[([^\]]+)\]", pb_src):
        for iid in re.findall(r"'([^']+)'", block):
            assert iid in item_ids, f"Broken itemId '{iid}' in set19Playbooks.ts"
    for block in re.findall(r"return\s*\[([^\]]+)\];", pb_src):
        for iid in re.findall(r"'([^']+)'", block):
            assert iid in item_ids, f"Broken recommended itemId '{iid}' in set19Playbooks.ts"
    for block in re.findall(r"(?:sunder|shred|wound):\s*\[([^\]]+)\]", rules_src):
        for iid in re.findall(r"'([^']+)'", block):
            assert iid in item_ids, f"Broken utility itemId '{iid}' in boardRules.ts"
    for block in re.findall(r"HIGH_FLEX_SLAMS = new Set\(\[([\s\S]*?)\]\);", slam_src):
        for iid in re.findall(r"'([^']+)'", block):
            assert iid in item_ids, f"Broken slam itemId '{iid}' in itemSlamEngine.ts"


@pytest.mark.asyncio
async def test_chat_request_image_base64_and_build_messages(monkeypatch):
    from unittest.mock import AsyncMock, MagicMock
    from app.models import ChatRequest
    from app.routes import chat as chat_route

    # Validation accepts optional base64 payload (with or without data URL prefix)
    req = ChatRequest(
        session_id="test_session_1234",
        message="Review this final board",
        mode="coach",
        image_base64="data:image/jpeg;base64,ZmFrZV9qcGVnX2J5dGVz",
    )
    assert req.image_base64 is not None

    # Rejects oversized payloads over max_length=2_500_000
    with pytest.raises(Exception):
        ChatRequest(session_id="test_session_1234", message="x", image_base64="a" * 2_500_001)

    # build_messages attaches raw base64 under user_msg["images"]
    fake_repo = MagicMock()
    fake_repo.get_recent = AsyncMock(return_value=[])
    monkeypatch.setattr(chat_route, "get_pool", AsyncMock(return_value=MagicMock()))
    monkeypatch.setattr(chat_route, "MessageRepository", lambda _pool: fake_repo)

    msgs = await chat_route.build_messages(
        session_id="test_session_1234",
        user_message="Review this board",
        mode="normal",
        image_base64="data:image/jpeg;base64,ZmFrZV9qcGVnX2J5dGVz",
    )
    assert msgs[-1]["role"] == "user"
    assert msgs[-1]["images"] == ["ZmFrZV9qcGVnX2J5dGVz"]

    # _strip_images_from_messages removes images cleanly for non-vision fallback
    stripped = chat_route._strip_images_from_messages(msgs)
    assert "images" not in stripped[-1]
    assert stripped[-1]["content"] == "Review this board"



