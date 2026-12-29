"""Chat endpoints with streaming support and conversation history."""
from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterable

import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse, StreamingResponse

from app.config import settings
from app.db import get_pool
from app.models import ChatRequest
from app.prompts import get_system_prompt
from app.repositories.message import MessageRepository
from app.services.router import RoutedQuery

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/chat", tags=["chat"])


def _format_citations(chunks: list[dict]) -> list[dict]:
    """Convert retrieved chunk dicts into frontend Citation payloads."""
    return [
        {
            "id": str(chunk["id"]),
            "source": chunk["source"],
            "heading": chunk.get("metadata", {}).get("heading_path", ""),
            "text": chunk["content"],
            "score": float(chunk.get("score", 0.0)),
        }
        for chunk in chunks
    ]


def _strip_data_url_prefix(image_base64: str) -> str:
    """Return raw base64 payload, stripping an optional data:image/...;base64, prefix."""
    stripped = image_base64.strip()
    if stripped.startswith("data:") and "," in stripped:
        return stripped.split(",", 1)[1].strip()
    return stripped


def _strip_images_from_messages(messages: list[dict]) -> list[dict]:
    """Return a shallow copy of messages with any multimodal 'images' keys removed."""
    return [{k: v for k, v in m.items() if k != "images"} for m in messages]


async def build_messages(
    session_id: str,
    user_message: str,
    mode: str,
    patch: str | None = None,
    top_k: int | None = None,
    router_result: RoutedQuery | None = None,
    entity_filter: str | None = None,
    retrieved_chunks: list[dict] | None = None,
    image_base64: str | None = None,
) -> list[dict]:
    """Build the messages array for Ollama: system + recent history + optional RAG & graph context."""
    pool = await get_pool()
    repo = MessageRepository(pool)

    recent = await repo.get_recent(session_id, settings.chat_history_window)

    messages: list[dict] = [{"role": "system", "content": get_system_prompt(mode)}]

    for msg in recent:
        messages.append({"role": msg["role"], "content": msg["content"]})

    # Inject pre-retrieved RAG context (or retrieve once if caller omitted retrieved_chunks)
    if mode in ("rag", "coach"):
        chunks = retrieved_chunks
        if chunks is None:
            from app.services.retrieval import retrieve_chunks
            effective_top_k = top_k if top_k is not None else settings.rag_top_k
            chunks = await retrieve_chunks(
                user_message,
                top_k=effective_top_k,
                patch=patch,
                entity_filter=entity_filter,
            )
        if chunks:
            context_lines = ["---CONTEXT---"]
            for i, chunk in enumerate(chunks, 1):
                heading = chunk.get("metadata", {}).get("heading_path", "")
                source = chunk.get("source", "unknown")
                heading_str = f" > {heading}" if heading else ""
                context_lines.append(f"[{i}] From: {source}{heading_str}")
                context_lines.append(chunk["content"][:500])
                context_lines.append("")
            context_lines.append("---CONTEXT---")
            messages.append({"role": "user", "content": "\n".join(context_lines)})

    # Inject exact verified graph stats & mechanics BEFORE RAG chunks to prevent hallucination
    if router_result and router_result.graph_data:
        exact_ctx = router_result.graph_data.get("exact_context")
        if exact_ctx:
            messages.append({
                "role": "system",
                "content": (
                    "---EXACT VERIFIED DATA (SET 19 · PATCH 19.2b)---\n"
                    f"{exact_ctx}\n"
                    "---END VERIFIED DATA---"
                ),
            })
        neighbors = router_result.graph_data.get("neighbors") or []
        if neighbors and not exact_ctx:
            entity = router_result.graph_data.get("entity", "Entity")
            graph_lines = ["---KNOWLEDGE GRAPH---", f"Related data for: {entity}"]
            for neighbor in neighbors[:5]:
                edge = neighbor.get("edge", "")
                node = neighbor.get("node", "")
                count = neighbor.get("count")
                count_str = f" ({count})" if count else ""
                graph_lines.append(f"  - {node}{count_str} [{edge}]")
            graph_lines.append("---END GRAPH---")
            messages.append({"role": "system", "content": "\n".join(graph_lines)})

    user_msg: dict = {"role": "user", "content": user_message}
    if image_base64:
        clean_b64 = _strip_data_url_prefix(image_base64)
        if clean_b64:
            user_msg["images"] = [clean_b64]
    messages.append(user_msg)
    return messages


async def stream_ollama_tokens(
    messages: list[dict],
    session_id: str,
    mode: str = "normal",
    user_message: str = "",
    patch: str | None = None,
    top_k: int | None = None,
    entity_filter: str | None = None,
    retrieved_chunks: list[dict] | None = None,
) -> AsyncIterable[str]:
    """Stream tokens from Ollama as structured SSE events.

    Emits citation_start before tokens, citation_progress on inline citation match,
    citation_end BEFORE done so clients always receive full citation payloads.
    """
    full_text = ""
    usage = {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}
    done_reason = "stop"
    streaming_citations: dict[str, dict] = {}

    if mode in ("rag", "coach") and (retrieved_chunks is not None or user_message):
        chunks = retrieved_chunks
        if chunks is None:
            from app.services.retrieval import retrieve_chunks
            effective_top_k = top_k if top_k is not None else settings.rag_top_k
            chunks = await retrieve_chunks(
                user_message,
                top_k=effective_top_k,
                patch=patch,
                entity_filter=entity_filter,
            )

        for idx, chunk in enumerate(chunks, 1):
            citation_id = str(chunk["id"])
            heading = chunk.get("metadata", {}).get("heading_path", "")
            streaming_citations[citation_id] = {
                "id": citation_id,
                "idx": idx,
                "source": chunk["source"],
                "heading": heading,
                "content": chunk["content"],
                "score": float(chunk.get("score", 0.0)),
                "revealed": False,
            }
            cit_payload = {
                "citation": {
                    "id": citation_id,
                    "source": chunk["source"],
                    "heading": heading,
                }
            }
            yield f"event: citation_start\ndata: {json.dumps(cit_payload)}\n\n"

    has_images = any("images" in m for m in messages)

    async with httpx.AsyncClient(timeout=120.0) as client:
        attempt_messages = messages
        for attempt in range(2):
            payload = {
                "model": settings.ollama_chat_model,
                "messages": attempt_messages,
                "stream": True,
                "keep_alive": settings.ollama_keep_alive,
                "options": {"num_ctx": 8192},
            }
            async with client.stream(
                "POST",
                f"{settings.ollama_base_url}/api/chat",
                json=payload,
            ) as response:
                if response.status_code != 200:
                    if attempt == 0 and has_images and response.status_code in (400, 500):
                        body_bytes = await response.aread()
                        body_text = body_bytes.decode("utf-8", errors="ignore").lower()
                        if any(k in body_text for k in ("image", "vision", "multimodal", "unsupported", "clip")):
                            logger.warning("Ollama model rejected image input; retrying text-only")
                            attempt_messages = _strip_images_from_messages(messages)
                            continue
                    yield f"event: error\ndata: {json.dumps({'error': 'Ollama unavailable'})}\n\n"
                    return

                async for line in response.aiter_lines():
                    if not line.strip():
                        continue
                    try:
                        chunk = json.loads(line)
                    except json.JSONDecodeError:
                        continue

                    content = chunk.get("message", {}).get("content", "")
                    if content:
                        full_text += content
                        for citation_id, cit in list(streaming_citations.items()):
                            if not cit["revealed"] and (f"[{cit['idx']}]" in full_text or citation_id in full_text):
                                progress_payload = {
                                    "citation": {
                                        "id": citation_id,
                                        "text_preview": cit["content"][:100],
                                    }
                                }
                                yield f"event: citation_progress\ndata: {json.dumps(progress_payload)}\n\n"
                                cit["revealed"] = True
                        yield f"event: token\ndata: {json.dumps({'token': content})}\n\n"

                    if chunk.get("done"):
                        usage["completion_tokens"] = chunk.get("eval_count", 0)
                        usage["prompt_tokens"] = chunk.get("prompt_eval_count", 0)
                        usage["total_tokens"] = usage["prompt_tokens"] + usage["completion_tokens"]
                        done_reason = chunk.get("done_reason", "stop")
                break

    # Emit citation_end BEFORE event: done so clients retain full citation payloads
    final_citations = []
    for citation_id, cit in streaming_citations.items():
        end_cit = {
            "id": citation_id,
            "text": cit["content"],
            "score": cit["score"],
            "source": cit["source"],
            "heading": cit["heading"],
        }
        final_citations.append(end_cit)
        yield f"event: citation_end\ndata: {json.dumps({'citation': end_cit})}\n\n"

    yield f"event: done\ndata: {json.dumps({'done': True, 'done_reason': done_reason, 'usage': usage})}\n\n"

    try:
        pool = await get_pool()
        repo = MessageRepository(pool)
        await repo.create(
            session_id=session_id,
            role="assistant",
            content=full_text,
            metadata={"usage": usage, "citations": final_citations},
        )
    except Exception:
        logger.debug("Failed to persist assistant message", exc_info=True)


async def chat_non_streaming(
    messages: list[dict],
    session_id: str,
    retrieved_chunks: list[dict] | None = None,
) -> dict:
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
        response = await client.post(
            f"{settings.ollama_base_url}/api/chat",
            json=payload,
        )
        if response.status_code in (400, 500) and has_images:
            body_text = response.text.lower()
            if any(k in body_text for k in ("image", "vision", "multimodal", "unsupported", "clip")):
                logger.warning("Ollama model rejected image input; retrying text-only")
                payload["messages"] = _strip_images_from_messages(messages)
                response = await client.post(
                    f"{settings.ollama_base_url}/api/chat",
                    json=payload,
                )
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
    """Chat endpoint with single-pass RAG retrieval and streaming/non-streaming support."""
    if request.session_id is None:
        raise HTTPException(status_code=400, detail="session_id is required")

    effective_top_k = request.top_k if request.top_k is not None else settings.rag_top_k
    router_result = None
    retrieved_chunks: list[dict] = []

    if request.mode in ("rag", "coach") and request.message:
        try:
            from app.services.router import QueryRouter
            q_router = QueryRouter()
            # Graph lookup only; RAG retrieval happens exactly once right below
            router_result = await q_router.route(request.message, top_k=effective_top_k, include_rag=False)
        except Exception as e:
            logger.warning(f"QueryRouter failed: {e}")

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
        metadata={},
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
