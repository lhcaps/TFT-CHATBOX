"""Query routing service: graph-first exact stats (Set 19 Patch 19.2b), RAG fallback, MetaTFT enrichment."""
from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from enum import Enum
from typing import Optional

logger = logging.getLogger(__name__)


class QuerySource(str, Enum):
    GRAPH = "graph"
    RAG = "rag"
    METATFT = "metatft"


@dataclass
class RoutedQuery:
    """Result of query routing."""
    text: str
    sources: list[QuerySource]
    graph_data: Optional[dict] = None
    rag_chunks: list[dict] = field(default_factory=list)
    metatft_data: Optional[dict] = None
    attribution: list[str] = field(default_factory=list)


GRAPH_PATTERNS = [
    re.compile(r"items?\s+(for|on|with)\s+\w+", re.IGNORECASE),
    re.compile(r"best\s+items?", re.IGNORECASE),
    re.compile(r"traits?\s+(for|on|with)\s+\w+", re.IGNORECASE),
    re.compile(r"breakpoint", re.IGNORECASE),
    re.compile(r"recipe\s+(for|of)\s+\w+", re.IGNORECASE),
    re.compile(r"stats?\s+(for|of)\s+\w+", re.IGNORECASE),
    re.compile(r"\b(hp|armor|mr|mana|range|ad|unlock|prismatic|7-?cost|19\.2b?|nerf|buff)\b", re.IGNORECASE),
]

METATFT_PATTERNS = [
    re.compile(r"top\s+comps?", re.IGNORECASE),
    re.compile(r"best\s+comp", re.IGNORECASE),
    re.compile(r"meta", re.IGNORECASE),
    re.compile(r"tier\s+(list)?", re.IGNORECASE),
]

RAG_PATTERNS = [
    re.compile(r"how\s+to\s+(play|build)", re.IGNORECASE),
    re.compile(r"strategy", re.IGNORECASE),
    re.compile(r"patch\s+notes?", re.IGNORECASE),
    re.compile(r"when\s+to\s+(roll|level)", re.IGNORECASE),
    re.compile(r"should\s+i\s+(roll|level|sell)", re.IGNORECASE),
]

_normalize_pattern = re.compile(r"[^a-z0-9]+")


def _normalize(name: str) -> str:
    return _normalize_pattern.sub("_", name.lower().strip()).strip("_")


def classify_query(query: str) -> tuple[list[QuerySource], list[str]]:
    """Classify a query and return ordered sources + extracted candidate tokens."""
    sources: list[QuerySource] = []
    detected_entities: list[str] = []

    for pattern in GRAPH_PATTERNS:
        m = pattern.search(query)
        if m:
            if QuerySource.GRAPH not in sources:
                sources.insert(0, QuerySource.GRAPH)
            words = m.group(0).split()
            if len(words) > 1:
                detected_entities.append(words[-1])

    for pattern in METATFT_PATTERNS:
        if pattern.search(query):
            if QuerySource.METATFT not in sources:
                sources.append(QuerySource.METATFT)
            if QuerySource.RAG not in sources:
                sources.append(QuerySource.RAG)

    for pattern in RAG_PATTERNS:
        if pattern.search(query):
            if QuerySource.RAG not in sources:
                sources.append(QuerySource.RAG)

    if not sources:
        sources = [QuerySource.GRAPH, QuerySource.RAG]

    return sources, detected_entities


def _format_champion_block(node: dict) -> str:
    st = node.get("stats") or {}
    name = node.get("display_name") or node.get("name")
    traits = ", ".join(node.get("traits") or [])
    hp_val = "Untargetable (None)" if st.get("hp") is None else st.get("hp")
    lines = [
        f"CHAMPION: {name} | Cost: {node.get('cost')} | Traits: {traits} | Role: {node.get('role', 'flex')}",
        f"  Stats: HP={hp_val}, AD={st.get('ad')}, AS={st.get('attackSpeed')}, Armor={st.get('armor')}, MR={st.get('mr')}, Mana={st.get('initialMana')}/{st.get('mana')}, Range={st.get('range')}, Crit={st.get('critChance')}",
    ]
    ab = node.get("ability") or {}
    if ab.get("name"):
        lines.append(f"  Ability: {ab['name']}")
        if ab.get("variables"):
            var_parts = []
            for vname, stars in list(ab["variables"].items())[:8]:
                if isinstance(stars, dict):
                    s = "/".join(str(stars[k]) for k in ("1", "2", "3") if k in stars)
                    if "4" in stars:
                        s += f" (4*: {stars['4']})"
                    var_parts.append(f"{vname}: {s}")
            if var_parts:
                lines.append("  Scaling (1*/2*/3*): " + " | ".join(var_parts))
    unlock = node.get("unlock")
    if unlock:
        lvl = f"Req Lvl {unlock['req_level']}+" if unlock.get("req_level") else "Any Level"
        lines.append(f"  UNLOCK [{unlock.get('category')}, {lvl}]: {unlock.get('quest')} (Tip: {unlock.get('tip')})")
    for pch in node.get("patch_changes") or []:
        lines.append(f"  PATCH {pch['patch']} ({pch.get('date')}): " + "; ".join(pch.get("notes") or []))
    return "\n".join(lines)


def _format_item_block(node: dict) -> str:
    recipe = " + ".join(node.get("recipe") or []) or "Non-craftable"
    lines = [
        f"ITEM: {node.get('name')} | Category: {node.get('category')} | Recipe: {recipe}",
    ]
    if node.get("effects"):
        lines.append(f"  Effects: {node['effects']}")
    for pch in node.get("patch_changes") or []:
        lines.append(f"  PATCH {pch['patch']}: " + "; ".join(pch.get("notes") or []))
    return "\n".join(lines)


def _format_trait_block(node: dict) -> str:
    bps = "/".join(str(b) for b in (node.get("breakpoints") or []))
    lines = [f"TRAIT: {node.get('name')} ({node.get('trait_type')}) | Breakpoints: {bps}"]
    if node.get("desc"):
        lines.append("  " + node["desc"].replace("\n", " | ")[:260])
    return "\n".join(lines)


class QueryRouter:
    """Routes queries directly to Knowledge Graph exact stats before RAG fallback."""

    def __init__(self):
        self._graph = None

    @property
    def graph(self):
        if self._graph is None:
            from app.graph import knowledge_graph
            self._graph = knowledge_graph.get()
        return self._graph

    async def route(self, query: str, top_k: int = 6, include_rag: bool = True) -> RoutedQuery:
        sources, _ = classify_query(query)
        result = RoutedQuery(text=query, sources=sources)

        result.graph_data = await self._query_graph(query)
        if result.graph_data:
            result.attribution.append("graph")

        if include_rag and QuerySource.RAG in sources:
            result.rag_chunks = await self._query_rag(query, top_k)
            if result.rag_chunks:
                result.attribution.append("rag")

        return result

    async def _query_graph(self, query: str) -> dict | None:
        """Match real champion/item/trait/quest/patch entities directly in the Set 19 graph."""
        try:
            q_low = query.lower()
            matched_nodes: list[tuple[str, dict]] = []
            seen_ids: set[str] = set()

            for nid, data in self.graph.nodes(data=True):
                ntype = data.get("type")
                if ntype not in ("champion", "item", "trait", "prismatic_quest"):
                    continue
                name = str(data.get("name") or "").strip()
                if len(name) < 3:
                    continue
                if re.search(rf"\b{re.escape(name.lower())}\b", q_low):
                    if nid not in seen_ids:
                        seen_ids.add(nid)
                        matched_nodes.append((nid, data))

            exact_blocks: list[str] = []
            neighbors: list[dict] = []

            # Format matched entities (cap to avoid bloating prompt)
            for nid, data in matched_nodes[:8]:
                ntype = data.get("type")
                if ntype == "champion":
                    exact_blocks.append(_format_champion_block(data))
                elif ntype == "item":
                    exact_blocks.append(_format_item_block(data))
                elif ntype == "trait":
                    exact_blocks.append(_format_trait_block(data))
                elif ntype == "prismatic_quest":
                    exact_blocks.append(
                        f"PRISMATIC QUEST ({data.get('band')}): {data.get('requirement')} -> {data.get('reward')}"
                    )

                for nbr in list(self.graph.neighbors(nid))[:4]:
                    ndata = self.graph.nodes[nbr]
                    edata = next(iter((self.graph.get_edge_data(nid, nbr) or {}).values()), {})
                    if ndata.get("type") == "prismatic_quest":
                        exact_blocks.append(
                            f"PRISMATIC QUEST ({ndata.get('band')}): {ndata.get('requirement')} -> {ndata.get('reward')}"
                        )
                    neighbors.append({
                        "node": ndata.get("display_name") or ndata.get("name", nbr),
                        "type": ndata.get("type", "unknown"),
                        "edge": edata.get("edge_type", "neighbor"),
                        "count": edata.get("count"),
                    })

            # Inject patch ledger summary if query asks about patch 19.2 / 19.2b / nerf / buff
            if any(k in q_low for k in ("19.2b", "19.2", "patch", "nerf", "buff", "hotfix")):
                ph = self.graph.graph.get("patch_history") or {}
                for pv in ("19.2b", "19.2"):
                    if pv in ph and (pv in q_low or "patch" in q_low or "nerf" in q_low or "buff" in q_low):
                        p = ph[pv]
                        exact_blocks.append(f"PATCH {pv} ({p.get('date')}): {p.get('summary')}")
                        for cid, notes in (p.get("champions") or {}).items():
                            exact_blocks.append(f"  - {cid}: " + "; ".join(notes))
                        for iid, notes in (p.get("items") or {}).items():
                            exact_blocks.append(f"  - item:{iid}: " + "; ".join(notes))

            # If asking for 7-costs generally
            if "7-cost" in q_low or "7 cost" in q_low:
                for nid, data in self.graph.nodes(data=True):
                    if data.get("type") == "champion" and data.get("cost") == 7 and nid not in seen_ids:
                        exact_blocks.append(_format_champion_block(data))

            if not exact_blocks and not neighbors:
                return None

            entity_label = ", ".join((d.get("display_name") or d.get("name", nid)) for nid, d in matched_nodes[:3]) or "Set 19 Patch 19.2b"
            return {
                "entity": entity_label,
                "exact_context": "\n\n".join(dict.fromkeys(exact_blocks)),
                "neighbors": neighbors[:10],
                "total": len(matched_nodes),
            }
        except Exception as e:
            logger.warning(f"Graph query failed: {e}")
            return None

    async def _query_rag(self, query: str, top_k: int) -> list[dict]:
        try:
            from app.services.retrieval import retrieve_chunks
            return await retrieve_chunks(query, mode="rag", top_k=top_k)
        except Exception as e:
            logger.warning(f"RAG query failed: {e}")
            return []
