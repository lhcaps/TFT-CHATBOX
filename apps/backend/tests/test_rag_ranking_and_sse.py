"""Unit tests for RAG 2.0 SQL RRF migration, reranking, SSE ordering, auth & CDragon adapter."""
from __future__ import annotations

import json
import sys
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = REPO_ROOT / "apps" / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import Settings, settings
from app.main import app
from app.models import ChatRequest
from app.routes import chat as chat_route
from app.services import retrieval
from app.services.ranking import rerank_chunks
from scripts.cdragon_adapter import normalize_cdragon_payload


def test_sql_migration_uses_chunks_and_rrf_ctes():
    """Verify both 0005 migration and retrieval._MIGRATION_SQL fix all 5 SQL defects."""
    sql_path = REPO_ROOT / "supabase" / "migrations" / "0005_rag2_entity_filter_and_rrf.sql"
    assert sql_path.exists(), "0005 migration file missing"
    for label, sql in [("0005", sql_path.read_text(encoding="utf-8")), ("retrieval", retrieval._MIGRATION_SQL)]:
        low = sql.lower()
        assert "pg_columns" not in low, f"{label} still references pg_columns"
        assert "document_chunks" not in low, f"{label} still references document_chunks"
        assert "id uuid" not in low, f"{label} still declares id uuid"
        assert "semantic_rank int" not in low, f"{label} still uses scalar semantic_rank"
        assert "information_schema.columns" in low, f"{label} missing information_schema.columns"
        assert "full outer join semantic" in low, f"{label} missing RRF FULL OUTER JOIN"
        assert "embedding <=> query_embedding asc" in low, f"{label} must order cosine distance ASC"


def test_rerank_chunks_orders_by_multi_factor_score():
    chunks = [
        {
            "id": "old",
            "content": "old patch note",
            "source": "patch_16",
            "score": 0.9,
            "metadata": {"patch": "16.0", "entity_type": "general", "ingested_at": "2020-01-01T00:00:00Z"},
        },
        {
            "id": "curr",
            "content": "Briar current patch",
            "source": "tft_set17",
            "score": 0.85,
            "metadata": {"patch": "17.1", "entity_type": "champion", "ingested_at": "2026-12-28T00:00:00Z"},
        },
    ]
    ranked = rerank_chunks(chunks, query="Briar")
    assert ranked[0]["id"] == "curr"
    assert "_ranking" in ranked[0]


def test_config_repo_local_cache_and_env_aliases(monkeypatch):
    monkeypatch.setenv("CHAT_MODEL", "qwen3:4b")
    monkeypatch.setenv("EMBEDDING_MODEL", "qwen3-embedding:0.6b")
    monkeypatch.setenv("EMBEDDING_DIMENSIONS", "1024")
    s = Settings(_env_file=None)
    assert s.ollama_chat_model == "qwen3:4b"
    assert s.ollama_embedding_model == "qwen3-embedding:0.6b"
    assert s.ollama_embedding_dims == 1024
    assert "c:\\users" not in s.tft_cache_dir.lower()
    assert str(REPO_ROOT).lower() in s.tft_cache_dir.lower()


def test_cdragon_adapter_normalizes_payload():
    sample = {
        "setData": [
            {
                "number": 16,
                "name": "Old Set",
                "champions": [{"name": "OldUnit", "cost": 1, "traits": ["OldTrait"]}],
                "traits": [],
            },
            {
                "number": 17,
                "name": "Space Gods",
                "champions": [{"name": "Briar", "cost": 1, "traits": ["Anima"], "apiName": "TFT17_Briar"}],
                "traits": [{"name": "Anima", "effects": [{"minUnits": 3}, {"minUnits": 6}], "apiName": "TFT17_Anima"}],
            },
        ],
        "items": [
            {"name": "Adaptive Helm", "composition": ["Negatron Cloak", "Tear of the Goddess"], "apiName": "TFT_Item_AdaptiveHelm"},
            {"name": "Debug Item", "composition": [], "apiName": "TFT_Item_DebugDummy"},
        ],
    }
    out = normalize_cdragon_payload(sample)
    assert out["set"] == 17
    assert out["champions"][0]["name"] == "Briar"
    assert out["traits"][0]["breakpoints"] == [3, 6]
    assert len(out["items"]) == 1


@pytest.mark.asyncio
async def test_sse_emits_citation_end_before_done():
    """Ensure streaming SSE yields citation_start -> token -> citation_end -> done."""
    ollama_lines = [
        json.dumps({"message": {"content": "Check [1] Briar."}, "done": False}),
        json.dumps({"message": {"content": ""}, "done": True, "eval_count": 5, "prompt_eval_count": 10, "done_reason": "stop"}),
    ]

    class FakeStreamResp:
        status_code = 200

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def aiter_lines(self):
            for line in ollama_lines:
                yield line

    class FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        def stream(self, *args, **kwargs):
            return FakeStreamResp()

    fake_chunks = [
        {"id": 42, "source": "tft_set17", "content": "Briar 1-cost Anima", "score": 0.91, "metadata": {"heading_path": "Champions"}}
    ]

    with patch("app.routes.chat.httpx.AsyncClient", FakeAsyncClient), patch(
        "app.routes.chat.get_pool", AsyncMock(side_effect=RuntimeError("skip db"))
    ):
        events: list[str] = []
        async for raw in chat_route.stream_ollama_tokens(
            messages=[{"role": "user", "content": "Briar"}],
            session_id="test-session-123",
            mode="rag",
            user_message="Briar",
            retrieved_chunks=fake_chunks,
        ):
            for line in raw.splitlines():
                if line.startswith("event: "):
                    events.append(line.split("event: ", 1)[1].strip())

    assert events[0] == "meta", f"Expected meta first, got {events}"
    assert events[1] == "citation_start", f"Expected citation_start after meta, got {events}"
    assert "citation_progress" in events
    assert "token" in events
    assert "citation_end" in events
    assert "done" in events
    assert events.index("meta") < events.index("citation_start") < events.index("citation_end") < events.index("done"), f"Wrong SSE order: {events}"


@pytest.mark.asyncio
async def test_chat_calls_retrieve_chunks_exactly_once():
    fake_pool = MagicMock()
    fake_conn = AsyncMock()
    fake_cm = AsyncMock()
    fake_cm.__aenter__.return_value = fake_conn
    fake_cm.__aexit__.return_value = False
    fake_pool.acquire.return_value = fake_cm

    retrieve_mock = AsyncMock(return_value=[])
    msg_repo = AsyncMock()
    msg_repo.get_recent = AsyncMock(return_value=[])
    msg_repo.create = AsyncMock(return_value={})
    sess_repo = AsyncMock()
    sess_repo.get = AsyncMock(return_value={"id": "sess-12345678"})

    req = ChatRequest(session_id="sess-12345678", message="best comp?", mode="rag", stream=False)

    with (
        patch("app.services.retrieval.retrieve_chunks", retrieve_mock),
        patch("app.routes.chat.get_pool", AsyncMock(return_value=fake_pool)),
        patch("app.routes.chat.MessageRepository", return_value=msg_repo),
        patch("app.repositories.session.SessionRepository", return_value=sess_repo),
        patch("app.routes.chat.chat_non_streaming", AsyncMock(return_value={"text": "ok", "usage": {}, "done_reason": "stop", "citations": []})),
    ):
        resp = await chat_route.chat(req)
        assert resp.status_code == 200
        assert retrieve_mock.await_count == 1, f"Expected 1 retrieval, got {retrieve_mock.await_count}"


def test_mutating_ingest_and_patch_endpoints_require_api_key(monkeypatch):
    monkeypatch.setattr(settings, "api_secret_key", "unit-test-secret")
    client = TestClient(app)

    for path in ["/api/ingest/tft-static", "/api/ingest/metatft", "/api/ingest/tft-set17", "/api/ingest/batch", "/api/ingest/batch/all", "/api/patch/status/refresh"]:
        r_no_auth = client.post(path, json={"processor": "champion"} if path.endswith("/batch") else None)
        assert r_no_auth.status_code in (401, 422), f"{path} allowed unauthenticated request: {r_no_auth.status_code}"

        r_bad_auth = client.post(path, headers={"Authorization": "Bearer wrong-key"})
        assert r_bad_auth.status_code == 401, f"{path} accepted bad key: {r_bad_auth.status_code}"
