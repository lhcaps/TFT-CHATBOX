"""Mocked-Ollama E2E integration tests for Story 29 Local AI Agent Bridge."""
from __future__ import annotations

import json
import sys
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.application.chat_service import build_chat_messages, stream_ollama_sse
from app.application.query_router import QueryRouter
from app.domain.models import ChatRequest
from app.routes import chat as chat_route

FULL_8_UNIT_CONTEXT = {
    "round": "4-2",
    "stage": "stage4",
    "level": 8,
    "xp": 12,
    "hp": 42,
    "livesLeft": 3,
    "gold": 48,
    "interest": 4,
    "maxInterest": 5,
    "streak": 3,
    "econVerdict": "ROLL_DOWN",
    "board": [
        {"id": "malzahar", "name": "Malzahar", "star": 2, "row": 3, "col": 0, "items": ["blue_buff", "morellonomicon"]},
        {"id": "baron_nashor", "name": "Baron Nashor", "star": 1, "row": 0, "col": 3, "items": ["bloodthirster"]},
        {"id": "annie", "name": "Annie", "star": 2, "row": 0, "col": 2, "items": ["sunfire_cape"]},
        {"id": "akali_kda", "name": "Akali", "star": 1, "row": 2, "col": 6, "items": []},
        {"id": "ahri", "name": "Ahri", "star": 2, "row": 3, "col": 6, "items": ["adaptive_helm"]},
        {"id": "evelynn", "name": "Evelynn", "star": 2, "row": 1, "col": 5, "items": []},
        {"id": "elise", "name": "Elise", "star": 2, "row": 0, "col": 4, "items": []},
        {"id": "neeko", "name": "Neeko", "star": 2, "row": 0, "col": 1, "items": ["warmog_s_armor"]},
    ],
    "bench": [{"id": "xayah", "name": "Xayah", "star": 1}],
    "heldComponents": ["recurve_bow", "b_f_sword"],
    "completedBag": ["last_whisper"],
    "augments": ["hedge_fund"],
    "activeTraits": [{"id": "k_da", "name": "K/DA", "count": 5, "reached": 5}],
    "missingUtility": ["shred"],
    "unlockStates": [{"id": "baron_nashor", "name": "Baron Nashor", "status": "in_progress", "reqLevel": None, "progress": "Catalyst active"}],
    "topPlaybook": {"id": "malz_baron", "name": "Malzahar to Baron", "carryId": "baron_nashor", "matchPct": 88},
    "vn2Ref": {"patch": "19.2b", "boardsParsed": 320, "topComps": ["k_da+renegade"]},
}


@pytest.mark.asyncio
async def test_local_ai_board_context_kg_injection_and_sse_position_action():
    """Verify full 8-unit board_context injects exact stats/unlocks and streams meta -> citation_start -> token -> citation_end -> done."""
    router = QueryRouter()
    routed = await router.route("What should I do now?", include_rag=False, board_context=FULL_8_UNIT_CONTEXT)
    assert routed.graph_data is not None
    exact_ctx = routed.graph_data["exact_context"]
    assert "Malzahar" in exact_ctx
    assert "Baron Nashor" in exact_ctx
    assert "Annie" in exact_ctx
    assert "HP=2500" in exact_ctx
    assert "60,000" in exact_ctx

    msgs = await build_chat_messages(
        recent_history=[],
        user_message="Should I roll down?",
        mode="coach",
        router_result=routed,
        retrieved_chunks=[],
        board_context=FULL_8_UNIT_CONTEXT,
        lang="vi",
    )
    sys_blob = "\n".join(m["content"] for m in msgs if m["role"] == "system")
    assert "LIVE BOARD CONTEXT" in sys_blob
    assert "HP: 42" in sys_blob
    assert "Gold: 48g" in sys_blob
    assert "ROLL_DOWN" in sys_blob
    assert "Vietnamese" in sys_blob

    pos_json = json.dumps({"type": "position_action", "preset": "anti_aoe", "reason": "spread vs AoE"})
    lines = [
        json.dumps({"message": {"content": "Roll to 20g. " + pos_json}, "done": False}),
        json.dumps({"message": {"content": ""}, "done": True, "eval_count": 12, "prompt_eval_count": 40}),
    ]

    class FakeResp:
        status_code = 200
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def aiter_lines(self):
            for l in lines:
                yield l

    class FakeClient:
        def __init__(self, *a, **kw): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        def stream(self, *a, **kw): return FakeResp()

    fake_chunks = [{"id": 7, "source": "set19", "content": "Baron unlock guide", "score": 0.9, "metadata": {}}]
    events = []
    tokens = []
    async for raw in stream_ollama_sse(
        messages=msgs,
        mode="coach",
        model_name="qwen3:4b",
        ollama_base_url="http://localhost:11434",
        keep_alive="5m",
        client_factory=FakeClient,
        retrieved_chunks=fake_chunks,
        has_board_context=True,
    ):
        for line in raw.splitlines():
            if line.startswith("event: "):
                events.append(line[7:].strip())
            elif line.startswith("data: ") and '"token"' in line:
                tokens.append(json.loads(line[6:])["token"])

    assert events[0] == "meta"
    assert events.index("meta") < events.index("citation_start") < events.index("token") < events.index("citation_end") < events.index("done")
    assert '"position_action"' in "".join(tokens)


@pytest.mark.asyncio
async def test_local_ai_backward_compat_minimal_request_and_langs():
    req_min = ChatRequest(session_id="sess_12345678", message="Best K/DA items", mode="rag")
    assert req_min.board_context is None
    assert req_min.lang is None

    msgs_en = await build_chat_messages(recent_history=[], user_message="hi", mode="coach", lang="en")
    assert "clear English" in msgs_en[0]["content"]
    msgs_vi = await build_chat_messages(recent_history=[], user_message="hi", mode="coach", lang="vi")
    assert "Vietnamese" in msgs_vi[0]["content"]


@pytest.mark.asyncio
async def test_local_ai_image_forward_and_text_only_retry():
    captured_payloads: list[dict] = []

    class FakeRespVisionFail:
        status_code = 400
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def aread(self): return b'{"error":"this model does not support image input"}'

    class FakeRespOk:
        status_code = 200
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def aiter_lines(self):
            yield json.dumps({"message": {"content": "Text-only fallback ok"}, "done": True})

    class FakeClient:
        def __init__(self, *a, **kw): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        def stream(self, _method, _url, json=None):
            captured_payloads.append(json)
            return FakeRespVisionFail() if len(captured_payloads) == 1 else FakeRespOk()

    msgs = await build_chat_messages(
        recent_history=[],
        user_message="Review board",
        mode="coach",
        image_base64="data:image/jpeg;base64,ZmFrZQ==",
    )
    out = []
    async for raw in stream_ollama_sse(
        messages=msgs,
        mode="coach",
        model_name="qwen3:4b",
        ollama_base_url="http://localhost:11434",
        keep_alive="5m",
        client_factory=FakeClient,
    ):
        out.append(raw)

    assert len(captured_payloads) == 2
    assert "images" in captured_payloads[0]["messages"][-1]
    assert "images" not in captured_payloads[1]["messages"][-1]
    assert any("Text-only fallback ok" in x for x in out)


@pytest.mark.asyncio
async def test_local_ai_graceful_error_on_connect_refused_and_timeout():
    class FailConnectClient:
        def __init__(self, *a, **kw): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        def stream(self, *a, **kw): raise httpx.ConnectError("refused")

    class FailTimeoutClient:
        def __init__(self, *a, **kw): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        def stream(self, *a, **kw): raise httpx.TimeoutException("timeout")

    ev1 = [r async for r in stream_ollama_sse(
        messages=[{"role": "user", "content": "hi"}],
        mode="normal",
        model_name="qwen3:4b",
        ollama_base_url="http://localhost:11434",
        keep_alive="5m",
        client_factory=FailConnectClient,
    )]
    assert any("event: error" in r and "unreachable" in r for r in ev1)

    ev2 = [r async for r in stream_ollama_sse(
        messages=[{"role": "user", "content": "hi"}],
        mode="normal",
        model_name="qwen3:4b",
        ollama_base_url="http://localhost:11434",
        keep_alive="5m",
        client_factory=FailTimeoutClient,
    )]
    assert any("event: error" in r and "timed out" in r for r in ev2)


def test_fastapi_chat_route_streams_meta_token_done_with_board_context():
    """Verify real FastAPI POST /api/chat accepts board_context + lang='vi' and emits SSE meta -> token -> done."""
    from fastapi.testclient import TestClient
    from app.main import app

    fake_pool = MagicMock()
    fake_conn = AsyncMock()
    fake_cm = AsyncMock()
    fake_cm.__aenter__.return_value = fake_conn
    fake_cm.__aexit__.return_value = False
    fake_pool.acquire.return_value = fake_cm

    msg_repo = AsyncMock()
    msg_repo.get_recent = AsyncMock(return_value=[])
    msg_repo.create = AsyncMock(return_value={})
    sess_repo = AsyncMock()
    sess_repo.get = AsyncMock(return_value={"id": "sess_e2e_12345"})

    class FakeResp:
        status_code = 200
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def aiter_lines(self):
            yield json.dumps({"message": {"content": "Roll manh giu mau."}, "done": False})
            yield json.dumps({"message": {"content": ""}, "done": True, "eval_count": 5, "prompt_eval_count": 20})

    class FakeClient:
        def __init__(self, *a, **kw): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        def stream(self, *a, **kw): return FakeResp()

    with (
        patch("app.routes.chat.get_pool", AsyncMock(return_value=fake_pool)),
        patch("app.routes.chat.MessageRepository", return_value=msg_repo),
        patch("app.repositories.session.SessionRepository", return_value=sess_repo),
        patch("app.services.retrieval.retrieve_chunks", AsyncMock(return_value=[])),
        patch("app.routes.chat.httpx.AsyncClient", FakeClient),
    ):
        client = TestClient(app)
        resp = client.post(
            "/api/chat",
            json={
                "session_id": "sess_e2e_12345",
                "message": "Nên roll không?",
                "mode": "coach",
                "lang": "vi",
                "board_context": FULL_8_UNIT_CONTEXT,
                "stream": True,
            },
        )
        assert resp.status_code == 200
        assert "text/event-stream" in resp.headers.get("content-type", "")
        body = resp.text
        assert "event: meta" in body
        assert '"has_board_context": true' in body
        assert "event: token" in body
        assert "Roll manh giu mau." in body
        assert "event: done" in body
