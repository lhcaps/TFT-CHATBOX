#!/usr/bin/env python3
"""Ingest official TFT Set 19: Prismatic Tour (Patch 19.2b) packs into Supabase pgvector (VECTOR(1024)).

Usage:
    .\.venv\Scripts\python.exe -B apps/backend/scripts/ingest_tft_set19.py
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import settings
from app.db import close_pool, get_pool
from app.services.ollama import ollama

DATA_DIR = BACKEND_ROOT / "data"
PACK_PATH = DATA_DIR / "tft_set19_patch19_2b_data_pack.json"
MECH_PATH = DATA_DIR / "tft_set19_mechanics_19_2b.json"
BATCH_SIZE = 32


def _hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:32]


def build_chunks(pack: dict[str, Any], mech: dict[str, Any]) -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc).isoformat()
    unlocks = {u["id"]: u for u in mech.get("champion_unlocks", [])}
    chunks: list[dict[str, Any]] = []

    for c in pack.get("champions", []):
        st = c.get("stats") or {}
        ab = c.get("ability") or {}
        hp = "Untargetable (None)" if st.get("hp") is None else st.get("hp")
        lines = [
            f"## {c['display_name']} ({c['cost']}-cost Champion, Set 19 Patch 19.2b)",
            f"Traits: {', '.join(c.get('traits', []))} | Role: {c.get('role', 'flex')}",
            f"Stats: HP {hp}, AD {st.get('ad')}, AS {st.get('attackSpeed')}, Armor {st.get('armor')}, MR {st.get('mr')}, Mana {st.get('initialMana')}/{st.get('mana')}, Range {st.get('range')}",
        ]
        if ab.get("name"):
            lines.append(f"Ability: {ab['name']} — {ab.get('desc', '')[:450]}")
        u = unlocks.get(c["id"])
        if u:
            lvl = f"Level {u['req_level']}+" if u.get("req_level") else "Any Level"
            lines.append(f"Unlock ({u['category']}, {lvl}): {u['quest']} Tip: {u.get('tip', '')}")
        chunks.append({
            "content": "\n".join(lines),
            "source": "tft_set19_patch19_2b_data_pack.json",
            "metadata": {"entity_type": "champion", "entity_id": c["id"], "patch": "19.2b", "set": 19, "ingested_at": now},
        })

    for t in pack.get("traits", []):
        bps = "/".join(str(b) for b in t.get("breakpoints", []))
        chunks.append({
            "content": f"## {t['name']} ({t['category']} Trait)\nBreakpoints: {bps}\n{t.get('desc', '')[:500]}",
            "source": "tft_set19_patch19_2b_data_pack.json",
            "metadata": {"entity_type": "trait", "entity_id": t["id"], "patch": "19.2b", "set": 19, "ingested_at": now},
        })

    for bucket in ("components", "combined", "radiants", "artifacts", "emblems"):
        for item in (pack.get("items") or {}).get(bucket, []):
            recipe = " + ".join(item.get("recipe", [])) or "Non-craftable"
            chunks.append({
                "content": f"## {item['name']} ({item.get('category', bucket)} Item)\nRecipe: {recipe}\nEffects: {item.get('effects', {})}\n{item.get('desc', '')[:350]}",
                "source": "tft_set19_patch19_2b_data_pack.json",
                "metadata": {"entity_type": "item", "entity_id": item["id"], "patch": "19.2b", "set": 19, "ingested_at": now},
            })

    for q in mech.get("prismatic_tour_quests", []):
        chunks.append({
            "content": f"## {q['augment']} (Prismatic Tour Quest)\nBand: {q['band']} | Difficulty: {q['difficulty']}\nRequirement: {q['requirement']}\nReward: {q['reward']}",
            "source": "tft_set19_mechanics_19_2b.json",
            "metadata": {"entity_type": "system", "patch": "19.2b", "set": 19, "ingested_at": now},
        })

    for pv, pdata in (mech.get("patch_history") or {}).items():
        body = [f"## TFT Patch {pv} ({pdata.get('date')}) — {pdata.get('summary', '')}"]
        for k, notes in (pdata.get("champions") or {}).items():
            body.append(f"- {k}: " + "; ".join(notes))
        for k, notes in (pdata.get("items") or {}).items():
            body.append(f"- item {k}: " + "; ".join(notes))
        chunks.append({
            "content": "\n".join(body),
            "source": "tft_set19_mechanics_19_2b.json",
            "metadata": {"entity_type": "patch_notes", "patch": pv, "set": 19, "ingested_at": now},
        })

    return chunks


async def ingest_all() -> dict[str, int]:
    pack = json.loads(PACK_PATH.read_text(encoding="utf-8"))
    mech = json.loads(MECH_PATH.read_text(encoding="utf-8"))
    chunks = build_chunks(pack, mech)
    dims = min(settings.ollama_embedding_dims, 1024)
    pool = await get_pool()
    ingested = 0

    for i in range(0, len(chunks), BATCH_SIZE):
        batch = chunks[i : i + BATCH_SIZE]
        embeddings = await ollama.generate_embeddings([c["content"] for c in batch])
        async with pool.acquire() as conn:
            for c, emb in zip(batch, embeddings):
                vec = json.dumps(emb[:dims])
                await conn.execute(
                    """
                    INSERT INTO chunks (content, content_hash, source, metadata, embedding)
                    VALUES ($1, $2, $3, $4::jsonb, $5::vector)
                    ON CONFLICT (source, content_hash)
                    DO UPDATE SET content = EXCLUDED.content, metadata = EXCLUDED.metadata, embedding = EXCLUDED.embedding
                    """,
                    c["content"],
                    _hash(c["content"]),
                    c["source"],
                    json.dumps(c["metadata"]),
                    vec,
                )
                ingested += 1

    async with pool.acquire() as conn:
        await conn.execute(
            """
            UPDATE patch_info
            SET current_patch = '19.2b', latest_available = '19.2b', last_ingested = NOW(), ingest_status = 'success', updated_at = NOW()
            WHERE id = 1
            """
        )
    await close_pool()
    return {"ingested": ingested, "total": len(chunks)}


if __name__ == "__main__":
    print(asyncio.run(ingest_all()))
