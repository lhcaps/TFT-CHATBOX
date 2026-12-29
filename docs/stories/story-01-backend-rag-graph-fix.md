# Story 01 — Backend Stability, RAG 2.0 SQL Fix & Deterministic Graph Tests

- **Priority:** P0 (Blocker)
- **Estimate:** 4.0h
- **BMAD Role Owner:** Architect + Dev
- **Standards:** Karpathy (verify schema before editing, surgical diffs), Ponytail (minimal working fix + tests), Zero Drive C writes (`.venv` via Python 3.11 inside repo).

## Problem Statement
1. `apps/backend/app/services/retrieval.py` `_MIGRATION_SQL` contains 5 fatal SQL bugs (`pg_columns`, `document_chunks`, `id uuid`, scalar `semantic_rank`, ascending cosine distance order).
2. `apps/backend/app/routes/chat.py` executes `retrieve_chunks()` twice per request and emits `event: citation_end` **after** `event: done`.
3. `apps/backend/app/graph/builder.py` expects 6 JSON data packs, but only `tft_set17_patch17_1_data_pack.json` exists in git, causing `tests/test_graph.py` to fail on fresh checkout.
4. `apps/backend/app/routes/ingest.py` leaves 5 ingest routes (`/tft-static`, `/metatft`, `/tft-set17`, `/batch`, `/batch/all`) without `Depends(verify_api_key)`.
5. `apps/backend/app/config.py` defaults `tft_cache_dir` to `Path.home() / ".tft-copilot" / "cache"` (Drive C) and lacks env alias alignment with `infra/.env.example`.
6. `apps/backend/requirements.txt` omits `beautifulsoup4`, `lxml`, and `pytest` (dev).

## Target Files
- `supabase/migrations/0005_rag2_entity_filter_and_rrf.sql` (new canonical migration; leave historical `0001..0004` untouched or document duplicate `0003_*` ordering)
- `apps/backend/app/services/retrieval.py`
- `apps/backend/app/routes/chat.py`
- `apps/backend/app/routes/ingest.py`
- `apps/backend/app/config.py`
- `apps/backend/requirements.txt`
- `apps/backend/tests/test_graph.py` (adjust baseline assertions to handle core pack cleanly while still validating full-pack counts when optional files are present)
- `apps/backend/tests/test_rag_ranking_and_sse.py` (new focused unit test for reranking + SSE event order + single retrieval)

## Acceptance Criteria
1. All 5 SQL defects fixed in both `supabase/migrations/0005_rag2_entity_filter_and_rrf.sql` and `_MIGRATION_SQL` in `retrieval.py`:
   - Uses `information_schema.columns` (or `pg_attribute` / `pg_class`)
   - Targets real table `chunks` with `id integer` (`SERIAL`)
   - Computes per-row semantic rank and full-text rank via RRF CTEs (no scalar variable reuse)
   - Orders cosine similarity **descending** (`ORDER BY embedding <=> query_embedding ASC` or `1 - (embedding <=> query_embedding) DESC`)
2. `chat.py` calls `retrieve_chunks()` **exactly once** per request (pass retrieved chunks into `stream_ollama_tokens`) and yields `citation_end` **before** `event: done`.
3. All mutating `POST /api/ingest/*` endpoints enforce `Depends(verify_api_key)`.
4. `config.py` defaults `tft_cache_dir` to repo-local `.cache/tft-copilot` and supports `AliasChoices` for `OLLAMA_CHAT_MODEL`/`CHAT_MODEL`, `OLLAMA_EMBEDDING_MODEL`/`EMBEDDING_MODEL`, `OLLAMA_EMBEDDING_DIMS`/`EMBEDDING_DIMENSIONS`.
5. `requirements.txt` includes `beautifulsoup4>=4.12.0` and `lxml>=5.0.0` (and `pytest` / `pytest-asyncio` listed cleanly in comments or `requirements-dev.txt`).
6. Graph builder & `tests/test_graph.py` pass deterministically on a fresh clone using `tft_set17_patch17_1_data_pack.json` (and do not crash when optional user-verified JSON packs are absent).

## Verification Commands
```powershell
$tmp = "D:\Study\Project\TFT-Chatbox\.tmp"
$env:TEMP = $tmp; $env:TMP = $tmp; $env:PIP_CACHE_DIR = "D:\Study\Project\TFT-Chatbox\.cache\pip"; $env:PYTHONDONTWRITEBYTECODE = "1"
& "C:\Users\ADMIN\AppData\Local\Programs\Python\Python311\python.exe" -m venv .venv
.\.venv\Scripts\python.exe -B -m pip install -r apps/backend/requirements.txt pytest pytest-asyncio
.\.venv\Scripts\python.exe -B -m pytest apps/backend/tests -v
.\.venv\Scripts\python.exe -B -m py_compile apps/backend/app/main.py apps/backend/app/routes/chat.py apps/backend/app/services/retrieval.py apps/backend/app/routes/ingest.py apps/backend/app/config.py
Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
```
