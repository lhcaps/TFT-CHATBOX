"""Chat orchestration service (clean message assembly + resilient SSE streaming)."""
from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterable
from typing import Any, Optional

import httpx

from app.application.query_router import format_board_context_block
from app.domain.models import RoutedQuery
from app.domain.prompts import get_system_prompt

logger = logging.getLogger(__name__)


def format_citations(chunks: list[dict[str, Any]]) -> list[dict[str, Any]]:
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


def strip_data_url_prefix(image_base64: str) -> str:
    """Return raw base64 payload, stripping an optional data:image/...;base64, prefix."""
    stripped = image_base64.strip()
    if stripped.startswith("data:") and "," in stripped:
        return stripped.split(",", 1)[1].strip()
    return stripped


def strip_images_from_messages(messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Return a shallow copy of messages with any multimodal 'images' keys removed."""
    return [{k: v for k, v in m.items() if k != "images"} for m in messages]


async def build_chat_messages(
    recent_history: list[dict[str, Any]],
    user_message: str,
    mode: str,
    router_result: RoutedQuery | None = None,
    retrieved_chunks: list[dict[str, Any]] | None = None,
    board_context: Optional[dict[str, Any]] = None,
    lang: Optional[str] = None,
    image_base64: str | None = None,
) -> list[dict[str, Any]]:
    """Build Ollama chat messages with verified KG context, live board state, and optional image."""
    messages: list[dict[str, Any]] = [{"role": "system", "content": get_system_prompt(mode, lang=lang)}]

    for msg in recent_history:
        messages.append({"role": msg["role"], "content": msg["content"]})

    if mode in ("rag", "coach") and retrieved_chunks:
        context_lines = ["---CONTEXT---"]
        for i, chunk in enumerate(retrieved_chunks, 1):
            heading = chunk.get("metadata", {}).get("heading_path", "")
            source = chunk.get("source", "unknown")
            heading_str = f" > {heading}" if heading else ""
            context_lines.append(f"[{i}] From: {source}{heading_str}")
            context_lines.append(chunk["content"][:500])
            context_lines.append("")
        context_lines.append("---CONTEXT---")
        messages.append({"role": "user", "content": "\n".join(context_lines)})

    # Inject exact verified KG stats & unlock quests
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

    # Inject live Builder/Match/Unlock context
    if isinstance(board_context, dict) and board_context:
        messages.append({
            "role": "system",
            "content": format_board_context_block(board_context),
        })

    user_msg: dict[str, Any] = {"role": "user", "content": user_message}
    if image_base64:
        clean_b64 = strip_data_url_prefix(image_base64)
        if clean_b64:
            user_msg["images"] = [clean_b64]
    messages.append(user_msg)
    return messages


async def stream_ollama_sse(
    messages: list[dict[str, Any]],
    mode: str,
    model_name: str,
    ollama_base_url: str,
    keep_alive: str,
    client_factory: Any = httpx.AsyncClient,
    retrieved_chunks: list[dict[str, Any]] | None = None,
    has_board_context: bool = False,
    on_complete: Any = None,
) -> AsyncIterable[str]:
    """Stream tokens from Ollama as structured SSE: meta -> citation_start -> token -> citation_end -> done."""
    full_text = ""
    usage = {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}
    done_reason = "stop"
    streaming_citations: dict[str, dict[str, Any]] = {}

    meta_payload = {
        "model": model_name,
        "mode": mode,
        "has_board_context": has_board_context,
    }
    yield f"event: meta\ndata: {json.dumps(meta_payload)}\n\n"

    chunks = retrieved_chunks or []
    if mode in ("rag", "coach") and chunks:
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

    try:
        async with client_factory(timeout=120.0) as client:
            attempt_messages = messages
            for attempt in range(2):
                payload = {
                    "model": model_name,
                    "messages": attempt_messages,
                    "stream": True,
                    "keep_alive": keep_alive,
                    "options": {"num_ctx": 8192},
                }
                async with client.stream(
                    "POST",
                    f"{ollama_base_url}/api/chat",
                    json=payload,
                ) as response:
                    if response.status_code != 200:
                        if attempt == 0 and has_images and response.status_code in (400, 500):
                            body_bytes = await response.aread()
                            body_text = body_bytes.decode("utf-8", errors="ignore").lower()
                            if any(k in body_text for k in ("image", "vision", "multimodal", "unsupported", "clip")):
                                logger.warning("Ollama model rejected image input; retrying text-only")
                                attempt_messages = strip_images_from_messages(messages)
                                continue
                        yield f"event: error\ndata: {json.dumps({'error': f'Ollama unavailable (HTTP {response.status_code})'})}\n\n"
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
    except httpx.TimeoutException:
        yield f"event: error\ndata: {json.dumps({'error': 'Ollama timed out'})}\n\n"
        return
    except httpx.ConnectError:
        yield f"event: error\ndata: {json.dumps({'error': 'Ollama unreachable'})}\n\n"
        return
    except httpx.HTTPError as e:
        yield f"event: error\ndata: {json.dumps({'error': f'Ollama HTTP error: {e}'})}\n\n"
        return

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

    if on_complete is not None:
        try:
            await on_complete(full_text, usage, final_citations)
        except Exception:
            logger.debug("Failed to persist assistant message", exc_info=True)
