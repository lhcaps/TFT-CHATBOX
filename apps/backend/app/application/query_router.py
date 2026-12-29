"""Query routing service: graph-first exact stats (Set 19 Patch 19.2b) + live board_context entity extraction."""
from __future__ import annotations

import logging
import re
from typing import Any, Optional

from app.domain.models import QuerySource, RoutedQuery

logger = logging.getLogger(__name__)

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


def _format_champion_block(node: dict[str, Any]) -> str:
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
    trios = node.get("challenger_trios") or []
    if trios:
        t_str = "; ".join(
            f"[{' + '.join(t.get('items') or [])}] (n={t.get('count')}, avg={t.get('avg_placement')}, top4={round((t.get('top4_rate') or 0)*100)}%)"
            for t in trios[:2]
        )
        lines.append(f"  VN2+KR CHALLENGER ITEM TRIOS: {t_str}")
    mcomps = node.get("meta_comps") or []
    if mcomps:
        c_str = "; ".join(
            f"{'/'.join(c.get('traits') or [])} (n={c.get('sample_size')}, avg={c.get('avg_placement')}, top4={round((c.get('top4_rate') or 0)*100)}%, split={c.get('region_split')})"
            for c in mcomps[:2]
        )
        lines.append(f"  VN2+KR META COMPS: {c_str}")
    return "\n".join(lines)


def _format_item_block(node: dict[str, Any]) -> str:
    recipe = " + ".join(node.get("recipe") or []) or "Non-craftable"
    lines = [f"ITEM: {node.get('name')} | Category: {node.get('category')} | Recipe: {recipe}"]
    if node.get("effects"):
        lines.append(f"  Effects: {node['effects']}")
    for pch in node.get("patch_changes") or []:
        lines.append(f"  PATCH {pch['patch']}: " + "; ".join(pch.get("notes") or []))
    return "\n".join(lines)


def _format_trait_block(node: dict[str, Any]) -> str:
    bps = "/".join(str(b) for b in (node.get("breakpoints") or []))
    lines = [f"TRAIT: {node.get('name')} ({node.get('trait_type')}) | Breakpoints: {bps}"]
    if node.get("desc"):
        lines.append("  " + node["desc"].replace("\n", " | ")[:260])
    return "\n".join(lines)


def extract_board_context_entity_ids(board_context: Optional[dict[str, Any]]) -> list[str]:
    """Extract ordered entity IDs/names from live Builder board_context payload."""
    if not isinstance(board_context, dict):
        return []
    ids: list[str] = []
    seen: set[str] = set()

    def push(val: Any) -> None:
        if isinstance(val, str):
            s = val.strip()
            if s and s not in seen:
                seen.add(s)
                ids.append(s)

    for u in board_context.get("board") or []:
        if isinstance(u, dict):
            push(u.get("id"))
            for iid in u.get("items") or []:
                push(iid)
    for b in board_context.get("bench") or []:
        if isinstance(b, dict):
            push(b.get("id"))
    for us in board_context.get("unlockStates") or []:
        if isinstance(us, dict):
            push(us.get("id"))
    for cid in board_context.get("heldComponents") or []:
        push(cid)
    for iid in board_context.get("completedBag") or []:
        push(iid)
    for aid in board_context.get("augments") or []:
        push(aid)
    for tr in board_context.get("activeTraits") or []:
        if isinstance(tr, dict):
            push(tr.get("id"))
    return ids


def format_board_context_block(board_context: dict[str, Any]) -> str:
    """Format live Builder/Match/Unlock state into a compact system prompt block."""
    board_str = ", ".join(
        f"{u.get('name') or u.get('id')} {u.get('star', 1)}*@r{u.get('row')}c{u.get('col')}"
        + (f"[{','.join(u.get('items') or [])}]" if u.get("items") else "")
        for u in (board_context.get("board") or [])
        if isinstance(u, dict)
    ) or "empty"
    bench_str = ", ".join(
        f"{b.get('name') or b.get('id')} {b.get('star', 1)}*"
        for b in (board_context.get("bench") or [])
        if isinstance(b, dict)
    ) or "empty"
    traits_str = ", ".join(
        f"{t.get('name') or t.get('id')} {t.get('count')}/{t.get('reached')}"
        for t in (board_context.get("activeTraits") or [])
        if isinstance(t, dict)
    ) or "none"
    unlocks_str = ", ".join(
        f"{u.get('name') or u.get('id')}:{u.get('status')}({u.get('progress') or ''})"
        for u in (board_context.get("unlockStates") or [])
        if isinstance(u, dict)
    ) or "none"

    lines = [
        "---LIVE BOARD CONTEXT---",
        (
            f"Round: {board_context.get('round')} | Stage: {board_context.get('stage')} | "
            f"Level: {board_context.get('level')} (XP {board_context.get('xp', 0)}) | "
            f"HP: {board_context.get('hp')} (~{board_context.get('livesLeft', '?')} lives) | "
            f"Gold: {board_context.get('gold')}g (+{board_context.get('interest', 0)}g int / max {board_context.get('maxInterest', 5)}g) | "
            f"Streak: {board_context.get('streak', 0)} | Verdict: {board_context.get('econVerdict')}"
        ),
        f"Board: {board_str}",
        f"Bench: {bench_str}",
        f"Components: {', '.join(board_context.get('heldComponents') or []) or 'none'}",
        f"CompletedBag: {', '.join(board_context.get('completedBag') or []) or 'none'}",
        f"Augments: {', '.join(board_context.get('augments') or []) or 'none'}",
        f"Traits: {traits_str}",
        f"MissingUtility: {', '.join(board_context.get('missingUtility') or []) or 'none'}",
        f"Unlocks: {unlocks_str}",
    ]
    top_pb = board_context.get("topPlaybook")
    if isinstance(top_pb, dict):
        lines.append(f"TopPlaybook: {top_pb.get('name')} ({top_pb.get('matchPct')}%)")
    vn2 = board_context.get("vn2Ref")
    if isinstance(vn2, dict):
        lines.append(
            f"VN2ChallengerRef: patch={vn2.get('patch')} boards={vn2.get('boardsParsed')} top={', '.join(vn2.get('topComps') or [])}"
        )
    lines.append("---END LIVE BOARD CONTEXT---")
    return "\n".join(lines)


class QueryRouter:
    """Routes queries directly to Knowledge Graph exact stats before RAG fallback."""

    def __init__(self, graph_provider: Any = None):
        self._graph = None
        self._graph_provider = graph_provider

    @property
    def graph(self):
        if self._graph is None:
            if self._graph_provider is not None:
                self._graph = self._graph_provider.get()
            else:
                from app.graph import knowledge_graph
                self._graph = knowledge_graph.get()
        return self._graph

    async def route(
        self,
        query: str,
        top_k: int = 6,
        include_rag: bool = True,
        board_context: Optional[dict[str, Any]] = None,
    ) -> RoutedQuery:
        sources, _ = classify_query(query)
        result = RoutedQuery(text=query, sources=sources)

        result.graph_data = await self._query_graph(query, board_context=board_context)
        if result.graph_data:
            result.attribution.append("graph")

        if include_rag and QuerySource.RAG in sources:
            result.rag_chunks = await self._query_rag(query, top_k)
            if result.rag_chunks:
                result.attribution.append("rag")

        return result

    async def _query_graph(
        self,
        query: str,
        board_context: Optional[dict[str, Any]] = None,
    ) -> dict[str, Any] | None:
        """Match real champion/item/trait/quest/patch entities from query AND board_context."""
        try:
            q_low = (query or "").lower()
            matched_nodes: list[tuple[str, dict[str, Any]]] = []
            seen_ids: set[str] = set()

            # 1) Direct ID lookup from live board_context first (exact zero-ambiguity match)
            for eid in extract_board_context_entity_ids(board_context):
                if eid in seen_ids:
                    continue
                if eid in self.graph.nodes:
                    ndata = self.graph.nodes[eid]
                    if ndata.get("type") in ("champion", "item", "trait", "prismatic_quest", "augment"):
                        seen_ids.add(eid)
                        matched_nodes.append((eid, ndata))
                elif f"item_{eid}" in self.graph.nodes:
                    nid = f"item_{eid}"
                    if nid not in seen_ids:
                        seen_ids.add(nid)
                        matched_nodes.append((nid, self.graph.nodes[nid]))

            # 2) Free-text entity match from query
            for nid, data in self.graph.nodes(data=True):
                ntype = data.get("type")
                if ntype not in ("champion", "item", "trait", "prismatic_quest"):
                    continue
                if nid in seen_ids:
                    continue
                name = str(data.get("name") or "").strip()
                if len(name) < 3:
                    continue
                if re.search(rf"\b{re.escape(name.lower())}\b", q_low):
                    seen_ids.add(nid)
                    matched_nodes.append((nid, data))

            exact_blocks: list[str] = []
            neighbors: list[dict[str, Any]] = []
            block_cap = 14 if board_context else 8

            for nid, data in matched_nodes[:block_cap]:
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

                for nbr in list(self.graph.neighbors(nid))[:6]:
                    ndata = self.graph.nodes[nbr]
                    edge_dict = self.graph.get_edge_data(nid, nbr) or {}
                    edata = next(iter(edge_dict.values()), {})
                    if ndata.get("type") == "prismatic_quest":
                        exact_blocks.append(
                            f"PRISMATIC QUEST ({ndata.get('band')}): {ndata.get('requirement')} -> {ndata.get('reward')}"
                        )
                    co_edge = next((e for e in edge_dict.values() if e.get("edge_type") == "CO_PLAYED_WITH"), None)
                    if co_edge and data.get("type") == "champion":
                        exact_blocks.append(
                            f"  CO_PLAYED_WITH {data.get('display_name') or data.get('name')} -> "
                            f"{ndata.get('display_name') or ndata.get('name')} "
                            f"(co={round((co_edge.get('co_rate') or 0)*100)}%, avg={co_edge.get('avg_placement')}, n={co_edge.get('n')})"
                        )
                    neighbors.append({
                        "node": ndata.get("display_name") or ndata.get("name", nbr),
                        "type": ndata.get("type", "unknown"),
                        "edge": edata.get("edge_type", "neighbor"),
                        "count": edata.get("count"),
                    })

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

            if "7-cost" in q_low or "7 cost" in q_low:
                for nid, data in self.graph.nodes(data=True):
                    if data.get("type") == "champion" and data.get("cost") == 7 and nid not in seen_ids:
                        exact_blocks.append(_format_champion_block(data))

            if any(k in q_low for k in ("meta", "comp", "tier", "vn2", "kr", "challenger", "thách đấu", "đội hình")):
                meta_info = self.graph.graph.get("challenger_meta") or {}
                meta_comps = self.graph.graph.get("meta_comps") or []
                if meta_comps:
                    exact_blocks.append(
                        f"VN2+KR CHALLENGER SNAPSHOT (matches={meta_info.get('matches_parsed')}, "
                        f"boards={meta_info.get('boards_parsed')}, split={meta_info.get('region_counts')}):"
                    )
                    for mc in meta_comps[:5]:
                        exact_blocks.append(
                            f"  - {'/'.join(mc.get('traits') or [])} ({mc.get('primary_carry')}): "
                            f"n={mc.get('sample_size')}, avg={mc.get('avg_placement')}, "
                            f"top4={round((mc.get('top4_rate') or 0)*100)}%, regions={mc.get('region_split')}"
                        )

            if not exact_blocks and not neighbors:
                return None

            entity_label = (
                ", ".join((d.get("display_name") or d.get("name", nid)) for nid, d in matched_nodes[:3])
                or "Set 19 Patch 19.2b"
            )
            return {
                "entity": entity_label,
                "exact_context": "\n\n".join(dict.fromkeys(exact_blocks)),
                "neighbors": neighbors[:12],
                "total": len(matched_nodes),
            }
        except Exception as e:
            logger.warning(f"Graph query failed: {e}")
            return None

    async def _query_rag(self, query: str, top_k: int) -> list[dict[str, Any]]:
        try:
            from app.services.retrieval import retrieve_chunks
            return await retrieve_chunks(query, mode="rag", top_k=top_k)
        except Exception as e:
            logger.warning(f"RAG query failed: {e}")
            return []
