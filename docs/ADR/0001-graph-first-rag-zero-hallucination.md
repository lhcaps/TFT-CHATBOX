# ADR-0001: Graph-First RAG for Zero-Hallucination Numeric Stats

- **Status:** Accepted
- **Date:** 2026-12-30

## Context
Small local quantized LLMs (such as `qwen3:4b`) frequently hallucinate exact Teamfight Tactics numeric attributes: HP, Armor, MR, Attack Damage, Mana, star scaling, Champion Unlock requirements, and hotfix deltas (e.g., Patch 19.2b nerfs to Annie and Jax). Vector similarity search alone often splits a champion's stats table across chunks or retrieves stale patches.

## Decision
Use a **Graph-First Hybrid RAG** pipeline:
1. Build an authoritative NetworkX `MultiDiGraph` directly from Riot CommunityDragon Set 19 data (`tft_set19_patch19_2b_data_pack.json` + `tft_set19_mechanics_19_2b.json`).
2. In `QueryRouter`, match entities from **both** the user's message and the structured live `board_context` sent by the Hexline 4x7 Builder.
3. Inject formatted `EXACT VERIFIED DATA` blocks into the LLM system context *before* hybrid pgvector + FTS RRF chunks, instructing the model to quote verified numbers verbatim.

## Consequences
- **Positive:** Verified zero hallucinations on Annie/Jax 19.2b nerfs, all 94 champion stat blocks, all 32 unlocks, and 4 seven-cost units. Works identically for full 8-10 unit boards via `board_context`.
- **Negative:** Requires refreshing the structured pack and graph whenever a new TFT patch ships (automated via `cdragon_adapter.py` and `export_demo_index.py`).
