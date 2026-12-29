"""Knowledge graph infrastructure adapter."""
from app.graph import knowledge_graph
from app.graph.builder import build_graph, normalize_id
from app.graph.events import on_graph_reload

__all__ = ["knowledge_graph", "build_graph", "normalize_id", "on_graph_reload"]
