"""Knowledge graph construction from official Set 19 (Patch 19.2b) data packs."""
from __future__ import annotations

import re
from typing import Any

import networkx as nx

from app.graph.heuristics import assign_item_edges
from app.graph.loader import load_json


def normalize_id(name: str) -> str:
    """Normalize entity name to a safe graph node ID."""
    return re.sub(r"[^a-z0-9]+", "_", name.lower().strip()).strip("_")


def _safe_get(d: dict, *keys: str, default: Any = None) -> Any:
    for k in keys:
        if isinstance(d, dict):
            d = d.get(k)
        else:
            return default
        if d is None:
            return default
    return d


def _build_set19_graph(data_pack: dict[str, Any]) -> nx.MultiDiGraph:
    """Build primary Set 19: Prismatic Tour (Patch 19.2b) MultiDiGraph with exact stats."""
    G = nx.MultiDiGraph()
    G.graph["set"] = 19
    G.graph["set_name"] = "Prismatic Tour"
    G.graph["patch"] = _safe_get(data_pack, "metadata", "patch", default="19.2b")

    try:
        mech = load_json("tft_set19_mechanics_19_2b.json")
    except FileNotFoundError:
        mech = {}

    unlocks_by_id: dict[str, dict[str, Any]] = {
        u["id"]: u for u in (mech.get("champion_unlocks") or [])
    }
    patch_history: dict[str, Any] = mech.get("patch_history") or {}
    G.graph["patch_history"] = patch_history

    def _collect_changes(entity_kind: str, entity_id: str) -> list[dict[str, Any]]:
        changes: list[dict[str, Any]] = []
        for patch_ver, pdata in patch_history.items():
            notes = (pdata.get(entity_kind) or {}).get(entity_id) or []
            if notes:
                changes.append({"patch": patch_ver, "date": pdata.get("date"), "notes": notes})
        return changes

    # 1. Champions (94 exact CDragon units, dual Akali disambiguated via `id`)
    champions_raw: list[dict[str, Any]] = data_pack.get("champions") or []
    trait_champions: dict[str, list[str]] = {}
    for champ in champions_raw:
        cid = champ.get("id") or normalize_id(champ.get("display_name") or champ.get("name", ""))
        display_name = champ.get("display_name") or champ.get("name", "")
        traits_list = list(champ.get("traits") or [])
        for t in traits_list:
            trait_champions.setdefault(t, []).append(display_name)
        G.add_node(
            cid,
            type="champion",
            name=champ.get("name", ""),
            display_name=display_name,
            api_name=champ.get("api_name", ""),
            cost=champ.get("cost", 0),
            pool_cost=champ.get("pool_cost", champ.get("cost", 0)),
            traits=traits_list,
            role=champ.get("role", "flex"),
            stats=champ.get("stats") or {},
            ability=champ.get("ability") or {},
            unlock=unlocks_by_id.get(cid),
            patch_changes=_collect_changes("champions", cid),
            is_verified=True,
        )

    # 2. Traits (50: Bands, 14 Classes, Solo Artists, Systems)
    for trait in data_pack.get("traits") or []:
        t_name = trait.get("name", "")
        if not t_name:
            continue
        tid = trait.get("id") or normalize_id(t_name)
        G.add_node(
            tid,
            type="trait",
            name=t_name,
            api_name=trait.get("api_name", ""),
            trait_type=trait.get("category", "band"),
            breakpoints=list(trait.get("breakpoints") or []),
            desc=trait.get("desc", ""),
            effects=list(trait.get("effects") or []),
            is_verified=True,
        )
        for bp in trait.get("breakpoints") or []:
            G.add_edge(tid, tid, edge_type="TRAIT_BREAKPOINT", count=bp)

    # 3. HAS_TRAIT edges
    for champ in champions_raw:
        cid = champ.get("id") or normalize_id(champ.get("display_name") or champ.get("name", ""))
        for t_name in champ.get("traits") or []:
            tid = normalize_id(t_name)
            if cid in G and tid in G:
                G.add_edge(cid, tid, edge_type="HAS_TRAIT", count=len(trait_champions.get(t_name, [])))

    # 4. Items (components, combined, radiants, artifacts, emblems) + BUILDS_FROM
    items_raw: list[dict[str, Any]] = []
    pack_items = data_pack.get("items") or {}
    for bucket in ("components", "combined", "radiants", "artifacts", "emblems"):
        for item in pack_items.get(bucket) or []:
            name = item.get("name", "")
            if not name:
                continue
            raw_iid = item.get("id") or normalize_id(name)
            # Avoid overwriting same-named traits/champions (e.g. Ionic Spark band vs item)
            iid = f"item_{raw_iid}" if (raw_iid in G and G.nodes[raw_iid].get("type") != "item") else raw_iid
            recipe = list(item.get("recipe") or [])
            G.add_node(
                iid,
                type="item",
                name=name,
                api_name=item.get("api_name", ""),
                category=item.get("category", bucket),
                recipe=recipe,
                effects=item.get("effects") or {},
                desc=item.get("desc", ""),
                patch_changes=_collect_changes("items", raw_iid),
                is_verified=True,
            )
            item_entry = dict(item)
            item_entry["id"] = iid
            items_raw.append(item_entry)
            for comp in recipe:
                comp_id = normalize_id(comp)
                if comp_id not in G:
                    G.add_node(comp_id, type="item", name=comp, category="component", recipe=[], is_verified=True)
                G.add_edge(iid, comp_id, edge_type="BUILDS_FROM", role="component")

    # 5. Augments
    seen_aug: set[str] = set()
    for aug in data_pack.get("augments") or []:
        name = aug.get("name", "")
        if not name:
            continue
        aid = aug.get("id") or normalize_id(name)
        suffix = ""
        while aid + suffix in seen_aug:
            n = int(suffix.lstrip("_") or 0) + 1
            suffix = f"_{n}"
        final_id = aid + suffix
        seen_aug.add(final_id)
        G.add_node(
            final_id,
            type="augment",
            name=name,
            api_name=aug.get("api_name", ""),
            tier=aug.get("tier", "Silver"),
            desc=aug.get("desc", ""),
            is_verified=True,
        )

    # 6. Prismatic Tour Quests (5 bands)
    for quest in mech.get("prismatic_tour_quests") or []:
        band = quest.get("band", "")
        if not band:
            continue
        qid = f"prismatic_quest_{normalize_id(band)}"
        G.add_node(
            qid,
            type="prismatic_quest",
            name=f"{band} Prismatic Tour",
            band=band,
            augment=quest.get("augment", ""),
            requirement=quest.get("requirement", ""),
            reward=quest.get("reward", ""),
            difficulty=quest.get("difficulty", ""),
            is_verified=True,
        )
        band_id = normalize_id(band)
        if band_id in G:
            G.add_edge(band_id, qid, edge_type="PRISMATIC_QUEST")

    # 7. ITEM_FOR_CHAMPION heuristic edges
    assign_item_edges(G, champions_raw, items_raw)

    # 8. Optional Challenger Meta Snapshot enrichment (VN2 + KR CO_PLAYED_WITH + trios + meta comps)
    _enrich_graph_with_meta_snapshot(G)
    return G


def _enrich_graph_with_meta_snapshot(G: nx.MultiDiGraph) -> None:
    """Attach anonymized VN2+KR Challenger item trios, comps, and CO_PLAYED_WITH edges if present."""
    from pathlib import Path
    import json

    snap_path = Path(__file__).resolve().parents[3] / "frontend" / "public" / "data" / "challenger_meta_snapshot.json"
    if not snap_path.exists():
        return
    try:
        snap = json.loads(snap_path.read_text(encoding="utf-8"))
    except Exception:
        return

    meta = snap.get("meta") or {}
    G.graph["challenger_meta"] = meta
    G.graph["meta_comps"] = list(snap.get("comp_stats") or [])

    for uid, udata in (snap.get("unit_item_stats") or {}).items():
        if uid in G:
            G.nodes[uid]["challenger_items"] = udata

    for uid, trios in (snap.get("unit_item_trios") or {}).items():
        if uid in G:
            G.nodes[uid]["challenger_trios"] = trios

    for comp in snap.get("comp_stats") or []:
        carry = comp.get("primary_carry")
        if carry and carry in G:
            existing = list(G.nodes[carry].get("meta_comps") or [])
            existing.append({
                "comp_key": comp.get("comp_key"),
                "traits": comp.get("traits"),
                "sample_size": comp.get("sample_size"),
                "avg_placement": comp.get("avg_placement"),
                "top4_rate": comp.get("top4_rate"),
                "region_split": comp.get("region_split"),
            })
            G.nodes[carry]["meta_comps"] = existing[:3]

    for uid, partners in (snap.get("unit_cooccurrence") or {}).items():
        if uid not in G:
            continue
        for p in partners:
            pid = p.get("unit_id")
            if not pid or pid not in G:
                continue
            G.add_edge(
                uid,
                pid,
                edge_type="CO_PLAYED_WITH",
                co_rate=p.get("co_rate"),
                avg_placement=p.get("avg_placement"),
                n=p.get("count"),
                is_cross_trait=p.get("is_cross_trait"),
            )


def _build_legacy_set17_graph() -> nx.MultiDiGraph:
    """Legacy fallback graph builder for Set 17 pack when Set 19 data is absent."""
    G = nx.MultiDiGraph()
    G.graph["set"] = 17
    G.graph["set_name"] = "Space Gods"
    G.graph["patch"] = "17.1"
    data_pack = load_json("tft_set17_patch17_1_data_pack.json")
    for champ in _safe_get(data_pack, "champions", default=[]):
        name = champ.get("name", "")
        if name:
            G.add_node(
                normalize_id(name),
                type="champion",
                name=name,
                display_name=name,
                cost=champ.get("cost", 0),
                traits=champ.get("traits", []),
                is_verified=True,
            )
    for origin in _safe_get(data_pack, "origins", default=[]):
        t_name = origin.get("name", "")
        if t_name:
            G.add_node(normalize_id(t_name), type="trait", name=t_name, trait_type="origin", breakpoints=origin.get("breakpoints", []), is_verified=True)
    for cls_item in _safe_get(data_pack, "classes", default=[]):
        t_name = cls_item.get("name", "")
        if t_name and normalize_id(t_name) not in G:
            G.add_node(normalize_id(t_name), type="trait", name=t_name, trait_type="class", breakpoints=cls_item.get("breakpoints", []), is_verified=True)
    return G


def build_graph() -> nx.MultiDiGraph:
    """Build the Knowledge Graph preferring Set 19 (Patch 19.2b), falling back to Set 17."""
    try:
        set19 = load_json("tft_set19_patch19_2b_data_pack.json")
        if set19.get("champions"):
            return _build_set19_graph(set19)
    except FileNotFoundError:
        pass
    return _build_legacy_set17_graph()
