"""Compatibility shim re-exporting application QueryRouter."""
from app.application.query_router import (
    GRAPH_PATTERNS,
    METATFT_PATTERNS,
    RAG_PATTERNS,
    QueryRouter,
    QuerySource,
    RoutedQuery,
    _format_champion_block,
    _format_item_block,
    _format_trait_block,
    classify_query,
    extract_board_context_entity_ids,
    format_board_context_block,
)

__all__ = [
    "GRAPH_PATTERNS",
    "METATFT_PATTERNS",
    "RAG_PATTERNS",
    "QueryRouter",
    "QuerySource",
    "RoutedQuery",
    "classify_query",
    "extract_board_context_entity_ids",
    "format_board_context_block",
]
