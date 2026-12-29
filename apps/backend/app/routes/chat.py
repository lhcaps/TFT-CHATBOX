"""Chat endpoints delegating to application chat_service & query_router."""
from __future__ import annotations

import logging
from collections.abc import AsyncIterable
from typing import Any, Optional

import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse, StreamingResponse

from app.application.chat_service import (
    build_chat_messages,
    format_citations as _format_citations,
    stream_ollama_sse,
    strip_data_url_prefix as _strip_data_url_prefix,
    strip_images_from_messages as _strip_images_from_messages,
)
from app.application.query_router import QueryRouter, RoutedQuery
from app.config import settings
from app.db import get_pool
from app.domain.models import ChatRequest
from app.repositories.message import MessageRepository

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/chat", tags=["chat"])


async def build_messages(
    session_id: str,
    user_message: str,
    mode: str,
    patch: str | None = None,
    top_k: int | None = None,
    router_result: RoutedQuery | None = None,
    entity_filter: str | None = None,
    retrieved_chunks: list[dict[str, Any]] | None = None,
    image_base64: str | None = None,
    board_context: Optional[dict[str, Any]] = None,
    lang: Optional[str] = None,
) -> list[dict[str, Any]]:
    """Build messages array including history, RAG chunks, KG verified data, live board_context, and optional image."""
    pool = await get_pool()
    repo = MessageRepository(pool)
    recent = await repo.get_recent(session_id, settings.chat_history_window)

    chunks = retrieved_chunks
    if mode in ("rag", "coach") and chunks is None:
        from app.services.retrieval import retrieve_chunks
        effective_top_k = top_k if top_k is not None else settings.rag_top_k
        chunks = await retrieve_chunks(
            user_message,
            top_k=effective_top_k,
            patch=patch,
            entity_filter=entity_filter,
        )

    return await build_chat_messages(
        recent_history=recent,
        user_message=user_message,
        mode=mode,
        router_result=router_result,
        retrieved_chunks=chunks,
        board_context=board_context,
        lang=lang,
        image_base64=image_base64,
    )


async def stream_ollama_tokens(
    messages: list[dict[str, Any]],
    session_id: str,
    mode: str = "normal",
    user_message: str = "",
    patch: str | None = None,
    top_k: int | None = None,
    entity_filter: str | None = None,
    retrieved_chunks: list[dict[str, Any]] | None = None,
    has_board_context: bool = False,
) -> AsyncIterable[str]:
    """Stream SSE events (meta -> citation_start -> token -> citation_end -> done)."""
    chunks = retrieved_chunks
    if mode in ("rag", "coach") and chunks is None and user_message:
        from app.services.retrieval import retrieve_chunks
        effective_top_k = top_k if top_k is not None else settings.rag_top_k
        chunks = await retrieve_chunks(
            user_message,
            top_k=effective_top_k,
            patch=patch,
            entity_filter=entity_filter,
        )

    async def _persist(full_text: str, usage: dict[str, Any], final_citations: list[dict[str, Any]]) -> None:
        pool = await get_pool()
        repo = MessageRepository(pool)
        await repo.create(
            session_id=session_id,
            role="assistant",
            content=full_text,
            metadata={"usage": usage, "citations": final_citations},
        )

    async for event_str in stream_ollama_sse(
        messages=messages,
        mode=mode,
        model_name=settings.ollama_chat_model,
        ollama_base_url=settings.ollama_base_url,
        keep_alive=settings.ollama_keep_alive,
        client_factory=httpx.AsyncClient,
        retrieved_chunks=chunks,
        has_board_context=has_board_context,
        on_complete=_persist,
    ):
        yield event_str


async def chat_non_streaming(
    messages: list[dict[str, Any]],
    session_id: str,
    retrieved_chunks: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Get complete response from Ollama (non-streaming mode)."""
    has_images = any("images" in m for m in messages)

    async with httpx.AsyncClient(timeout=120.0) as client:
        payload = {
            "model": settings.ollama_chat_model,
            "messages": messages,
            "stream": False,
            "keep_alive": settings.ollama_keep_alive,
            "options": {"num_ctx": 8192},
        }
        response = await client.post(f"{settings.ollama_base_url}/api/chat", json=payload)
        if response.status_code in (400, 500) and has_images:
            body_text = response.text.lower()
            if any(k in body_text for k in ("image", "vision", "multimodal", "unsupported", "clip")):
                logger.warning("Ollama model rejected image input; retrying text-only")
                payload["messages"] = _strip_images_from_messages(messages)
                response = await client.post(f"{settings.ollama_base_url}/api/chat", json=payload)
        if response.status_code != 200:
            raise HTTPException(status_code=502, detail="Ollama unavailable")

        data = response.json()
        full_text = data.get("message", {}).get("content", "")
        usage = {
            "prompt_tokens": data.get("prompt_eval_count", 0),
            "completion_tokens": data.get("eval_count", 0),
            "total_tokens": data.get("prompt_eval_count", 0) + data.get("eval_count", 0),
        }
        citations = _format_citations(retrieved_chunks or [])

        pool = await get_pool()
        repo = MessageRepository(pool)
        await repo.create(
            session_id=session_id,
            role="assistant",
            content=full_text,
            metadata={"usage": usage, "citations": citations},
        )

        return {
            "text": full_text,
            "usage": usage,
            "done_reason": data.get("done_reason", "stop"),
            "citations": citations,
        }


@router.post("", response_model=None)
async def chat(request: ChatRequest) -> StreamingResponse | JSONResponse:
    """Chat endpoint with single-pass RAG retrieval, KG board_context injection, and SSE streaming."""
    if request.session_id is None:
        raise HTTPException(status_code=400, detail="session_id is required")

    effective_top_k = request.top_k if request.top_k is not None else settings.rag_top_k
    router_result = None
    retrieved_chunks: list[dict[str, Any]] = []

    if request.mode in ("rag", "coach") and (request.message or request.board_context):
        try:
            q_router = QueryRouter()
            router_result = await q_router.route(
                request.message,
                top_k=effective_top_k,
                include_rag=False,
                board_context=request.board_context,
            )
        except Exception as e:
            logger.warning(f"QueryRouter failed: {e}")

        if request.message:
            try:
                from app.services.retrieval import retrieve_chunks
                retrieved_chunks = await retrieve_chunks(
                    request.message,
                    mode=request.mode,
                    top_k=effective_top_k,
                    patch=request.patch,
                    entity_filter=request.entity_filter,
                )
            except Exception as e:
                logger.warning(f"RAG retrieval failed, continuing without chunks: {e}")

    try:
        messages = await build_messages(
            session_id=request.session_id,
            user_message=request.message,
            mode=request.mode,
            patch=request.patch,
            top_k=effective_top_k,
            router_result=router_result,
            entity_filter=request.entity_filter,
            retrieved_chunks=retrieved_chunks,
            image_base64=request.image_base64,
            board_context=request.board_context,
            lang=request.lang,
        )
    except Exception as e:
        logger.exception("build_messages failed")
        raise HTTPException(status_code=500, detail=f"build_messages error: {e}") from e

    pool = await get_pool()
    msg_repo = MessageRepository(pool)
    from app.repositories.session import SessionRepository
    sess_repo = SessionRepository(pool)
    existing = await sess_repo.get(request.session_id)
    if existing is None:
        async with pool.acquire() as conn:
            await conn.execute(
                "INSERT INTO sessions (id, title, mode) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING",
                request.session_id,
                None,
                request.mode,
            )
    await msg_repo.create(
        session_id=request.session_id,
        role="user",
        content=request.message,
        metadata={"lang": request.lang} if request.lang else {},
    )

    if request.stream:
        return StreamingResponse(
            stream_ollama_tokens(
                messages,
                request.session_id,
                request.mode,
                request.message,
                request.patch,
                effective_top_k,
                request.entity_filter,
                retrieved_chunks=retrieved_chunks,
                has_board_context=bool(request.board_context),
            ),
            media_type="text/event-stream",
        )

    try:
        result = await chat_non_streaming(messages, request.session_id, retrieved_chunks=retrieved_chunks)
        return JSONResponse(content=result)
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("chat_non_streaming failed")
        raise HTTPException(status_code=500, detail=f"chat_non_streaming error: {e}") from e
