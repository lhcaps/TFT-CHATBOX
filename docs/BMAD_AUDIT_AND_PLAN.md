# BMAD_AUDIT_AND_PLAN.md — Brownfield Audit, Gap Matrix & 6-Day Completion Plan

> **Repository:** `https://github.com/lhcaps/TFT-CHATBOX` (Local checkout: `D:\Study\Project\TFT-Chatbox`)
> **Audit Date:** 2026-12-29 (UTC+7)
> **Target Audience:** VNG ZingPlay Game Studios — Game Product Owner Fresher Program 2027 (GPOF 2027)
> **Hard Deadline:** `2027-01-04 23:59 (UTC+7)` (~6 days remaining)
> **Standards Enforced:** [`docs/AGENT_STANDARDS.md`](./AGENT_STANDARDS.md) | [`docs/UI_DESIGN_STANDARDS.md`](./UI_DESIGN_STANDARDS.md)

---

## 1. Executive Summary & Critical Branch Discovery

| Metric | Value | Notes |
|---|---|---|
| `main` branch (GitHub default) | **47 commits** (`c5ea7c6`, 2026-04-21) | Stops at Phase 4 (~35% complete). **Hiring panel visiting GitHub URL today misses 114 commits!** |
| `master` branch (actual HEAD) | **161 commits** (`86ed46e`, 2026-04-23) | +114 ahead / 0 behind `main`. Contains Phases 1–14 (v1.0–v1.4). |
| Functional Completion (`master`) | **~72%** | Core FastAPI, Supabase schema, React chat, NetworkX graph, n8n JSONs, entity cards, router implemented. |
| Demo / Hiring-Panel Readiness | **~45%** | Blocked by 5 SQL bugs in RAG 2.0, 5/6 missing graph data packs, zero Recruiter Demo Mode, AI-slop UI, and no `README.md`. |
| **6-Day Feasibility Verdict** | **HIGHLY FEASIBLE** | ~24h surgical Must-Ship MVP fits in Days 1–4 (Dec 29–Jan 2), leaving Days 5–6 (Jan 3–4) for QA, screenshots/video, and final push. |

---

## 2. Phase 1–14 Completion Map (`master` @ `86ed46e`)

| Phase(s) | Scope | Status | Evidence & Verified Issues |
|---|---|---|---|
| **1–2** | Env setup, FastAPI core, Sessions/Messages repos | **~90% Worked** | `apps/backend/app/main.py`, `repositories/`, `routes/sessions.py` functional. Issue: `Dockerfile` `HEALTHCHECK` calls `/health` but router is mounted under `/api/health`. |
| **3–4** | React SSE Chat + Base RAG Foundation | **~85% Worked** | `apps/frontend/src/hooks/useStreamingMessages.ts`, `ChatShell.tsx`, `routes/chat.py`, `services/retrieval.py` exist. Issues: double `retrieve_chunks()` per chat request; `citation_end` emitted after `done`. |
| **5–7** | TFT Static Ingest, n8n Automation, Smoke Tests | **~80% Worked** | `apps/backend/scripts/smoke_test_results.json` shows historical **75/75 PASS** (1,716s on RTX 4070 Ti SUPER). Issues: `patch_check.json` calls `/health` instead of `/api/health`; `patch_monitor.json` has duplicate JSON key `"options"` and compares DDragon version string (`16.x.1`) directly to TFT patch (`17.1`). |
| **8–10** | Patch State, MetaTFT Scraper, Hardening/Auth/Cache/GPU | **~75% Worked** | `patch_state.py`, `gpu_status.py`, `cache.py`, `middleware/auth.py` implemented. Issues: `requirements.txt` missing `beautifulsoup4` & `lxml` (needed by `scrape_patch17.py` & `scrape_set_overview.py`); `/api/ingest/tft-static`, `/metatft`, `/tft-set17`, `/batch`, `/batch/all` lack `Depends(verify_api_key)`. |
| **11** | NetworkX Knowledge Graph | **BROKEN on fresh clone** | `apps/backend/app/graph/builder.py` loads 6 JSON files, but **only `tft_set17_patch17_1_data_pack.json`** exists in repo. Missing 5 files (`deep_pack_v4`, `enhanced_pack`, `rolling_odds`, `items_formulas`, `augments_full`) cause `tests/test_graph.py` assertions to fail on fresh checkout. |
| **12–13** | UI Redesign + Smart Chat Engine (Entity Cards, Router) | **Functionally Present / FAILS UI Craft** | `compParser.ts`, `router.py`, `ChampionProfile.tsx`, `ItemCard.tsx`, `AugmentCard.tsx`, `TraitCard.tsx`, `CompCard.tsx`, `CoachLineOfPlay.tsx` exist. **Fails anti-slop standards**: heavy purple/cosmic theme (`EmptyState.tsx`, `Composer.tsx`), infinite pulsing glows (`ChampionProfile.tsx`, `CompCard.tsx`), `Inter` font, nested `h-screen`, typo `justify-content-between` (`CitationModal.tsx`), inline styles (`GpuBadge.tsx`, `PatchStatus.tsx`), unused dead hook (`hooks/useChat.ts`), and **zero Demo/Sandbox Mode** for reviewers without local GPU/Ollama. |
| **14** | RAG 2.0 (Metadata Filter, Rerank, Streaming Citations, Full Ingest) | **CRITICALLY BROKEN** | See exact verified defects in Section 3 below. |

---

## 3. Verified Top Blockers & Drift Analysis

### Blocker 1 — GitHub Default Branch Split (`main` vs `master`)
- `origin/main` = 47 commits (Phase 4 only). `origin/master` = 161 commits (Phase 14).
- **Risk**: Recruiters opening `https://github.com/lhcaps/TFT-CHATBOX` see an outdated Phase 4 snapshot with no Knowledge Graph, no Entity Cards, no Patch Monitor, and `.commit_msg.txt` in root.

### Blocker 2 — 5 SQL Bugs in RAG 2.0 Auto-Migration (`apps/backend/app/services/retrieval.py`)
1. Line 23: Queries nonexistent Postgres catalog `pg_columns` (should be `information_schema.columns` or `pg_attribute`).
2. Lines 24, 26, 34, 57, 72, 100, 108: Targets nonexistent table `document_chunks` (actual schema table in `supabase/migrations/0001_initial_schema.sql` is `chunks`).
3. Line 43: `RETURNS TABLE(id uuid, ...)` mismatches actual `chunks.id SERIAL` (`INT`).
4. Lines 45, 61, 89: Computes a single scalar `semantic_rank` from row 1 and reuses it across every row instead of joining each row's `s.rn`.
5. Lines 56, 99: `ORDER BY 1 - (embedding <=> query_embedding)` sorts **ascending** (worst cosine similarity ranked #1 instead of `DESC`).
- Plus `supabase/migrations/` has duplicate prefix `0003_*` (`0003_alter_session_id_length.sql` & `0003_hybrid_search_tft_patch.sql`).

### Blocker 3 — Double Retrieval & Broken SSE Citation Lifecycle (`apps/backend/app/routes/chat.py`)
- `retrieve_chunks()` is called **twice per request** (lines 52 in `build_messages` and 113 in `stream_ollama_tokens`), doubling latency and embedding cost.
- `event: citation_end` (line 182) is yielded **after** `event: done` (line 175), so `useStreamingMessages.ts` closes/finalizes the turn before full citation payloads land, and `citationsRef` mutations never trigger React state re-renders during progressive reveal.

### Blocker 4 — Missing Graph Data Packs & Unpinned Scraper Dependencies
- `apps/backend/app/graph/builder.py` references 6 JSON files; 5 are untracked/missing from git (`tft_set17_patch17_1_deep_pack_v4_user_verified.json`, `tft_set17_patch17_1_enhanced_pack.json`, `rolling_odds_user_verified.json`, `items_formulas_full_set17.json`, `augments_full_user_verified.json`).
- `apps/backend/requirements.txt` omits `beautifulsoup4`, `lxml`, and `pytest` (even though scrapers import `bs4` + `"lxml"` parser).

### Blocker 5 — Zero Recruiter Demo Mode (Usability Killer for GPOF 2027)
- Hiring managers do **not** have RTX 4070 Ti SUPER + Ollama (`qwen3:8b`, `qwen3-embedding:4b`) + local Supabase running.
- Without a Feature-Flagged **Demo / Sandbox Mode** (PixelPoint React pattern), the app opens to an error banner / blank screen.

### Blocker 6 — Anti-Slop UI Failures & Layout Bugs
- Nested `h-screen` (`App.tsx:82` + `ChatShell.tsx:66` + `index.css` `#root`), `justify-content-between` typo (`CitationModal.tsx:27`), inline styles (`GpuBadge.tsx`, `PatchStatus.tsx`, `CompCard.tsx`), cosmic purple theme + infinite box-shadow glows (`EmptyState.tsx`, `ChampionProfile.tsx`, `CompCard.tsx`, `Composer.tsx`), `Inter` font (`index.css:20`), unused `hooks/useChat.ts`.

### Blocker 7 — Infra, Security, Config Drift & Repo Hygiene
- `apps/backend/app/config.py:56` sets `tft_cache_dir = Path.home() / ".tft-copilot" / "cache"` (violates repo-local / zero-Drive-C rule).
- `infra/.env` is committed to git despite `.gitignore` containing `.env`.
- Env variable mismatch: `infra/.env.example` uses `CHAT_MODEL` / `EMBEDDING_MODEL` / `EMBEDDING_DIMENSIONS`, while `config.py` expects `OLLAMA_CHAT_MODEL` / `OLLAMA_EMBEDDING_MODEL` / `OLLAMA_EMBEDDING_DIMS`.
- `infra/docker-compose.yml` exposes `ports: []` for backend (no host port if tested directly) and `n8n` `patch_monitor.json` has duplicate `"options"` key + missing `verify_api_key` on 5 ingest endpoints (`tft-static`, `metatft`, `tft-set17`, `batch`, `batch/all`).
- Missing root `README.md` and root `.env.example`. Leftover `.cursor/settings.json`, `supabase/.branches/`, `supabase/.temp/`, and `.commit_msg.txt` (on `main`).

---

## 4. Runtime & Local Machine Check (2026-12-29)

| Tool | Status | Note |
|---|---|---|
| `git` | `2.54.0.windows.1` | Ready |
| `node` / `npm` | `v22.23.1` / `12.0.2` | Ready (cache must point inside repo `.cache/npm`) |
| `python` | `3.14.0` (default) / **`3.11` installed** | **Must use Python 3.11** for `.venv` to match `Dockerfile` (`python:3.11-slim`) and pinned `pydantic==2.10.4` / `asyncpg==0.30.0` |
| `docker` | `29.6.1` (daemon **stopped**) | Start Docker Desktop only if testing live containers in Story 2 |
| `ollama` | **NOT INSTALLED** | Confirms Story 3 (Demo Mode) is essential for instant verification & recruiter UX |

### 8-Month Dataset Freshness Note (Apr 2026 -> Dec 2026)
- Committed data (`tft_set17_patch17_1_data_pack.json`) is **Set 17: Space Gods / Patch 17.1** (verified snapshot from Apr 2026).
- **Policy**: Be transparent in UI and `README.md` — label it honestly as `Snapshot: Set 17 · Patch 17.1 (Verified Apr 2026)` and highlight the automated Riot DDragon + n8n refresh pipeline designed to ingest newer patches when running locally.

---

## 5. Must-Ship MVP Scope vs. Explicit Cut List

### Must-Ship MVP (6 Vertical Stories — ~24h, Days 1–4)

| # | Story File | Priority | Est. | Owner Role | Target Day |
|---|---|---|---|---|---|
| 1 | [`story-01-backend-rag-graph-fix.md`](./stories/story-01-backend-rag-graph-fix.md) | P0 | 4.0h | BMAD Dev + Architect | Day 1 (Dec 29–30) |
| 2 | [`story-02-infra-n8n-automation.md`](./stories/story-02-infra-n8n-automation.md) | P0 | 3.0h | BMAD Architect + Dev | Day 2 (Dec 30) |
| 3 | [`story-03-feature-flags-demo-mode.md`](./stories/story-03-feature-flags-demo-mode.md) | P0 | 4.0h | BMAD PM + Dev | Day 2–3 (Dec 31) |
| 4 | [`story-04-pixel-perfect-ui-overhaul.md`](./stories/story-04-pixel-perfect-ui-overhaul.md) | P0 | 6.0h | BMAD UX + Dev | Day 3 (Jan 1) |
| 5 | [`story-05-e2e-qa-visual-verify.md`](./stories/story-05-e2e-qa-visual-verify.md) | P1 | 3.5h | BMAD QA | Day 4 (Jan 2) |
| 6 | [`story-06-po-readme-hygiene.md`](./stories/story-06-po-readme-hygiene.md) | P1 | 3.5h | BMAD PM + Dev | Day 4 (Jan 2) |
| **Total** | **6 Stories** | — | **24.0h** | **Buffer: Days 5–6 (Jan 3–4)** | **Deadline: Jan 4 23:59** |

### Explicit Cut List (Deferred Out of Scope)
1. **Rive `.riv` animations**: Evaluated from PixelPoint Rive guide; skipped for timeline ROI (SVG + CSS/Framer Motion <220ms wins).
2. **Hosted cloud GPU / live Ollama server**: Replaced by Feature-Flagged Recruiter Demo Mode + reproducible local Docker/Ollama guide.
3. **Fabricating Set 18+ or inventing 252 missing augment entries**: Violates factual accuracy; graph & tests validate gracefully against verified `tft_set17_patch17_1_data_pack.json` (plus optional packs when supplied).
4. **Multi-user auth, RLS, cloud Supabase deployment**: Single-player local-first architecture decision unchanged.
5. **Deferred v2 backlog**: `gemma3:12b` Coach upgrade, Obsidian export, cross-session memory, eval harness.

---

## 6. 6-Day Execution Timeline (Dec 29, 2026 – Jan 4, 2027)

- **Day 1 (Dec 29–30):** Gate 1 approval -> Story 1 (Backend SQL, SSE, Graph, Auth, Config, `requirements.txt`, Python 3.11 `.venv` tests).
- **Day 2 (Dec 30–31):** Story 2 (Docker healthcheck, n8n workflows, env alignment) + start Story 3 (Feature Flag Provider + Demo fixtures).
- **Day 3 (Dec 31–Jan 1):** Finish Story 3 + Story 4 (Tactical obsidian/amber UI redesign, `PRODUCT.md`/`DESIGN.md`, anti-slop cleanup, Emil Kowalski motion).
- **Day 4 (Jan 2):** Story 5 (Build, typecheck, automated tests, responsive browser QA at 375/768/1280/1440px, real screenshots) + Story 6 (Repo hygiene, GPOF 2027 PO-grade `README.md`, prepare `master` -> `main` sync).
- **Days 5–6 (Jan 3–4):** Buffer for final visual polish, optional live demo recording (60–90s Loom/MP4 walkthrough), final review, and submission before `2027-01-04 23:59 UTC+7`.

---

## 7. Phase 2 Active Bug-Hunt Gate Log (Uncovered 2026-12-29)

- **Secret Audit (`git log -p -- infra/.env`):** **PASS** — zero real API keys, tokens, or Discord webhooks committed (only local `postgres:postgres` + `D:/Obsidian/Vault` defaults). No key rotation required; `infra/.env` untracked in Story 02.
- **Vector Dim Alignment:** `0001_initial_schema.sql:34`, `0002`, `0003`, and `retrieval.py:15` all enforce `VECTOR(1024)`. Adopted **`qwen3:4b` (Chat/Coach) + `qwen3-embedding:0.6b` (1024 native dims, 639 MB)** — zero schema break or truncation loss.
- **Bug C (P0 — Zero-C Violation):** `apps/backend/scripts/patch_refresh.py:8` hardcoded `Path.home() / ".tft-copilot" / "patch_cache.json"`. **Fix (Story 01):** route through `settings.tft_cache_dir` (`.cache/tft-copilot`).
- **Bug D (P0 — Graph Fallback & Trait Mislabel):** `apps/backend/app/graph/builder.py` ignored `items` & `systems` already embedded inside `tft_set17_patch17_1_data_pack.json`, and mislabeled all 23 origins as `"class"` when `deep_pack` was missing. **Fix (Story 01).**
- **Bug E (P1 — Per-Request DDL):** `apps/backend/app/services/retrieval.py:154` ran `_ensure_schema(pool)` on every `retrieve_chunks()` call. **Fix (Story 01):** `_schema_ensured` process-level guard.
- **Bug F (P0 — Triple Retrieval & Broken SSE):** `apps/backend/app/routes/chat.py` called `retrieve_chunks()` **3 times** (`router.route()`, `build_messages()`, `stream_ollama_tokens()`), inserted `graph_block` at `len(messages)-1`, checked `citation_id` instead of `[idx]` markers, emitted `citation_end` **after** `done`, and returned hardcoded `[]` in `chat_non_streaming()`. **Fix (Story 01).**
- **Bug G (P0 — Unauthenticated Mutating Routes):** `apps/backend/app/routes/patch_state.py:85` (`POST /api/patch/status/refresh`) imported `verify_api_key` without attaching `Depends(verify_api_key)`; 5 `POST /api/ingest/*` endpoints also lacked auth. **Fix (Story 01).**
- **Bug H (P0 — Dropped Live Citations):** `apps/frontend/src/api/chat.ts:187-218` `parseSSEPart()` ignored `event:` SSE lines and looked for `'citation_start' in data`, silently dropping 100% of live streaming citations. **Fix (Story 03).**
- **Bug I (P1 — Scroll & Prop Drop):** `apps/frontend/src/components/ChatShell.tsx:221` lacked `min-h-0 flex flex-col overflow-hidden` around `MessageList` and omitted `streamingCitations` prop. **Fix (Story 04).**
- **Bug J (P1 — Silent Drop on No Session & Duplicate Dots):** `apps/frontend/src/App.tsx:73` dropped messages when `currentSession` was null; `MessageList.tsx:96-105` rendered duplicate purple bouncing dots during streaming. **Fix (Story 03/04).**

