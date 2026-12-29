"""Unit tests for the Set 19: Prismatic Tour (Patch 19.2b) knowledge graph."""
from __future__ import annotations

import sys
from collections import Counter
from pathlib import Path

import networkx as nx

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.graph import knowledge_graph
from app.graph.builder import build_graph, normalize_id
from app.graph.heuristics import categorize_item, infer_role
from app.graph.models import ErrorResponse


class TestGraphConstruction:
    def test_graph_loads_all_set19_node_types(self):
        G = build_graph()
        types = {G.nodes[n].get("type") for n in G.nodes()}
        assert "champion" in types
        assert "trait" in types
        assert "item" in types
        assert "augment" in types
        assert "prismatic_quest" in types

    def test_graph_set19_minimum_node_counts(self):
        G = build_graph()
        counts = Counter(G.nodes[n].get("type") for n in G.nodes())
        assert counts["champion"] == 94, f"Expected 94 Set 19 champions, got {counts['champion']}"
        assert counts["trait"] == 50, f"Expected 50 Set 19 traits, got {counts['trait']}"
        assert counts["item"] >= 100, f"Expected >=100 items, got {counts['item']}"
        assert counts["augment"] >= 300, f"Expected >=300 augments, got {counts['augment']}"
        assert counts["prismatic_quest"] == 5, f"Expected 5 prismatic quests, got {counts['prismatic_quest']}"

    def test_node_attributes_includes_is_verified(self):
        G = build_graph()
        for node in list(G.nodes())[:5]:
            assert isinstance(G.nodes[node].get("is_verified"), bool)

    def test_builds_from_edges_exist(self):
        G = build_graph()
        builds_edges = [e for e in G.edges(data=True) if e[2].get("edge_type") == "BUILDS_FROM"]
        assert len(builds_edges) >= 40


class TestEdgesFixture:
    def test_has_trait_edges(self, sample_graph):
        G = sample_graph
        assert "anima" in G.neighbors("briar")
        edge_data = G.get_edge_data("briar", "anima")
        assert any(e.get("edge_type") == "HAS_TRAIT" for e in edge_data.values())

    def test_builds_from_edges(self, sample_graph):
        G = sample_graph
        assert "b_f_sword" in G.neighbors("bloodthirster")
        assert "negatron_cloak" in G.neighbors("bloodthirster")

    def test_item_for_champion_edge(self, sample_graph):
        G = sample_graph
        assert "bloodthirster" in G.predecessors("briar")


class TestNormalizationAndHeuristics:
    def test_normalize_ids(self):
        assert normalize_id("N.O.V.A.") == "n_o_v_a"
        assert normalize_id("B.F. Sword") == "b_f_sword"
        assert normalize_id("Bloodthirster") == "bloodthirster"
        assert not normalize_id("Anima  ").endswith("_")

    def test_heuristics(self):
        assert infer_role(3, ["Anima", "Invoker"]) == "AP"
        assert infer_role(2, ["Arcanist"]) == "AP"
        assert infer_role(5, []) == "AD"
        assert infer_role(1, []) == "TANK"
        assert categorize_item(["B.F. Sword", "Negatron Cloak"]) == "AD"
        assert categorize_item(["Needlessly Large Rod", "Giant's Belt"]) == "AP"


class TestGraphProperties:
    def test_depth_3_traversal_baron_nashor(self):
        G = build_graph()
        paths = dict(nx.single_source_shortest_path_length(G, "baron_nashor", cutoff=3))
        assert len(paths) > 0

    def test_graph_reload_preserves_structure(self):
        knowledge_graph.get()
        counts1 = dict(knowledge_graph.node_counts)
        knowledge_graph.reload()
        counts2 = dict(knowledge_graph.node_counts)
        assert counts1 == counts2

    def test_error_response_model(self):
        err = ErrorResponse(error="not found", entity="fake_champ", suggestions=["a", "b", "c"])
        assert err.error == "not found"
        assert len(err.suggestions) == 3
