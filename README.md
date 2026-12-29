# Hexline — Tactical Companion for TFT (Set 19: Prismatic Tour · Patch 19.2b)

**Live Demo (Zero Setup):** [https://hexline-iota.vercel.app](https://hexline-iota.vercel.app)

> **VNG ZingPlay Game Studios · GPOF 2027 Portfolio Showcase**
> Out-of-game tactical companion for *Teamfight Tactics* **Set 19: Prismatic Tour (Patch 19.2b)** combining official Riot **CommunityDragon** exact stats, a **NetworkX Knowledge Graph**, **Supabase pgvector RRF hybrid search**, local **Ollama** LLMs, and **n8n** patch monitoring — plus a zero-setup **Recruiter Demo Mode**.

![Hexline RAG View — Patch 19.2b & Baron Nashor 7-Cost](./docs/assets/demo-chat-desktop.png)

| Coach Mode: K/DA vs True Damage (1280×800) | Mobile UnitStatsGrid (375×812) |
| :---: | :---: |
| ![Hexline Coach Mode](./docs/assets/demo-coach-desktop.png) | ![Hexline Mobile View](./docs/assets/demo-mobile.png) |

> **Riot Games TFT Policy Compliance:** Unofficial fan/study project with zero Riot Games affiliation (product name **Hexline** deliberately avoids Riot/TFT trademarks). Strictly out-of-game: **no in-game overlay, no live opponent scouting, no screen reading, and no automated action macros**. Coach mode frames advice as options with trade-offs rather than dictating a single move.

---

## 1. Problem Statement & Target Player

**Problem:** Mid-core and competitive TFT players lose LP alt-tabbing between tier lists, unlock cheat sheets, and hotfix notes during 30-second planning phases. Pure-RAG chatbots hallucinate numeric champion stats (`HP`, `AD`, `AS`, `Armor`, `MR`, `Mana`, `Range`), per-star ability scaling, and unlock quest requirements.

**Target Player:** Players on a second monitor in a dim room needing **exact, zero-hallucination Set 19 data** and pivot trade-offs in under 3 seconds.

**Recruiter UX Decision (Feature Flags):** Because hiring reviewers rarely have an RTX GPU, Ollama, and Supabase running locally, **Hexline** defaults to a **zero-setup `DEMO` sandbox** (PixelPoint React Feature Flag pattern) backed by real CommunityDragon Set 19 / Patch 19.2b data, with a 1-click toggle to **`LOCAL` full-stack mode** (`?mode=local`).

---

## 2. Official Set 19: Prismatic Tour Data Coverage (Patch 19.2b)

| Dataset Dimension | Verified Count | Source |
|---|---|---|
| **Champions** | **94** (`15×1c, 18×2c, 16×3c, 22×4c, 19×5c, 4×7c`) incl. dual Akali (K/DA & True Damage) | Live CommunityDragon `en_us.json` |
| **Core Stats** | **0 nulls** (`armor`, `mr`, `ad`, `attackSpeed`, `mana`, `range`); exact `1★–4★` ability variables | [`tft_set19_patch19_2b_data_pack.json`](./apps/backend/data/tft_set19_patch19_2b_data_pack.json) |
| **Traits** | **50** (13 Bands, 14 Classes, 21 Solo Artists, 2 Systems) | Live CommunityDragon `en_us.json` |
| **Items & Augments** | **10** components · **52** combined · **44** radiants · **31** artifacts · **21** emblems · **391** augments | Live CommunityDragon `DA_` namespace |
| **Champion Unlocks** | **32 / 32** mapped 1:1 to graph nodes (incl. Baron Nashor, Rakan, Smeech, Sona) | [`tft_set19_mechanics_19_2b.json`](./apps/backend/data/tft_set19_mechanics_19_2b.json) |
| **Prismatic Tour Quests** | **5 / 5** (Heartsteel, Ionic Spark, K/DA, Pentakill, True Damage) | [`tft_set19_mechanics_19_2b.json`](./apps/backend/data/tft_set19_mechanics_19_2b.json) |
| **Patch Ledger** | `19.2b` hotfix (Dec 18, 2026: Annie shield, Jax attack) + `19.2` (Dec 15, 2026) | Verified against live CDragon vars |

![Hexline Empty State](./docs/assets/demo-empty-desktop.png)

---

## 3. Architecture (Zero-Hallucination Graph-First + RAG 2.0 + n8n)

```mermaid
flowchart LR
    U["Player / Reviewer (Hexline UI)"] --> FF{"Feature Flag\nDEMO vs LOCAL"}
    FF -- "DEMO (default)" --> D["Grounded Set 19 Engine\n(Patch 19.2b Snapshot)"]
    FF -- "LOCAL (?mode=local)" --> API["FastAPI Backend\n(Single-Pass Retrieval + SSE)"]
    API --> R["QueryRouter\n(Exact Entity Matcher)"]
    R --> KG["NetworkX Knowledge Graph\n94 Units · 50 Traits · 32 Unlocks · 5 Quests"]
    R --> RAG["Supabase pgvector HNSW\nRRF Hybrid Search (1024-dim)"]
    KG -- "EXACT VERIFIED DATA" --> LLM["Ollama Local Runtime\nqwen3:4b + qwen3-embedding:0.6b"]
    RAG -- "Reranked Chunks" --> LLM
    CD["Riot CommunityDragon\nen_us.json / vi_vn.json"] --> AD["cdragon_adapter.py"]
    AD --> KG
    N8N["n8n Patch Monitor\n(Bearer API Key)"] --> API
```

| Architectural Choice | Why Chosen |
|---|---|
| **Graph-first `EXACT VERIFIED DATA` injection** | Injects raw CDragon base stats, `1★–4★` scaling, Unlock quest, and Patch `19.2`/`19.2b` deltas into the system prompt **before** RAG chunks so `qwen3:4b` never guesses numbers. |
| **`qwen3:4b` + `qwen3-embedding:0.6b` (1024-dim)** | ~3.1 GB disk, ~5.5 GB VRAM; matches `VECTOR(1024)` in [`0005_rag2_entity_filter_and_rrf.sql`](./supabase/migrations/0005_rag2_entity_filter_and_rrf.sql) with zero truncation loss and bilingual VI/EN support. |
| **Collision-safe Knowledge Graph** | Automatically namespaces same-named entities (e.g. `Ionic Spark` band trait vs `item_ionic_spark` craftable item) and separates dual Akali (`akali_kda` / `akali_true_damage`). |
| **Backstage Obsidian + 1px Prismatic Hairline UI** | No rainbow slop, no purple neon glows; restrained OKLCH slate + Stage Amber with a single 1px `.prismatic-hairline` on the shell edge and 7-cost headliner cards ([`PRODUCT.md`](./PRODUCT.md), [`DESIGN.md`](./DESIGN.md)). |

---

## 4. Verified Results & Honest Status

| Check | Result | Evidence |
|---|---|---|
| **Set 19 Backend Suite (`pytest`)** | **24 / 24 PASS** (0.67s, Python 3.11) | [`test_set19_exact_stats.py`](./apps/backend/tests/test_set19_exact_stats.py), [`test_graph.py`](./apps/backend/tests/test_graph.py) |
| **Historical Set 17 smoke test (pre-migration baseline)** | **75 / 75 PASS** (`qwen3:8b` + `qwen3-embedding:4b`, 1716s; `gpu_available: false` recorded) | [`smoke_test_results.json`](./apps/backend/scripts/smoke_test_results.json) |
| **n8n workflow JSON validation** | **4 / 4 valid**, 0 duplicate keys | [`docs/QA_VERIFICATION_REPORT.md`](./docs/QA_VERIFICATION_REPORT.md) |
| **Frontend `tsc` + `vite build`** | Exit `0`, 0 errors (34.56 kB CSS) | [`apps/frontend/`](./apps/frontend) |
| **Headless Chrome CDP QA (4 breakpoints)** | **0 console errors, 0 failed requests, 0 overflow** (`1440/1280/768/375px`) | [`docs/QA_VERIFICATION_REPORT.md`](./docs/QA_VERIFICATION_REPORT.md) |
| **Secret audit (`git log -p -- infra/.env`)** | **0 real secrets leaked**; `infra/.env` untracked | Repo hygiene pass |

> **Honest Local Runtime Note:** Docker Desktop daemon and portable Ollama (`.tools/ollama/ollama.exe`) were not running on this audit host, so `DEMO` mode is fully verified end-to-end while `LOCAL` container/LLM startup is ready for 1-command launch below.

---

## 5. Quick Start

### Option A — Zero-Setup Recruiter Demo Mode (No GPU / No Docker / No DB)
Open the hosted build directly at **[https://hexline-iota.vercel.app](https://hexline-iota.vercel.app)**, or run locally:
```powershell
cd apps/frontend
npm install
npm run build
npm run preview
# Open http://localhost:4173/ (defaults to Hexline DEMO mode)
```

### Option B — Full Local Stack (Portable Ollama + Low-RAM Docker + Set 19 pgvector)
1. **Copy env template:** `Copy-Item infra/.env.example infra/.env` and set a strong `API_SECRET_KEY`.
2. **Start portable Ollama (repo-local `.tools/ollama` & `.models`, zero `C:` writes):**
   ```powershell
   .\scripts\start-local-ollama.ps1 -PullDefaults
   ```
3. **Refresh Set 19 data pack anytime from live Riot CommunityDragon:**
   ```powershell
   .\.venv\Scripts\python.exe -B apps/backend/scripts/cdragon_adapter.py --build-set19 --with-vi
   ```
4. **Apply Supabase migrations `0001..0005`, then ingest Set 19 into pgvector (`VECTOR(1024)`):**
   ```powershell
   .\.venv\Scripts\python.exe -B apps/backend/scripts/ingest_tft_set19.py
   ```
5. **Launch low-RAM Docker Compose (backend `512m`, n8n `512m`, frontend `256m`):**
   ```powershell
   docker compose -f infra/docker-compose.yml up -d --build
   # Open http://localhost:3001/?mode=local (n8n at http://localhost:5678)
   ```

### Run Verification Suite
```powershell
.\.venv\Scripts\python.exe -B -m pytest apps/backend/tests -v
cd apps/frontend; npm exec tsc -- --noEmit; npm run build
```

---

## Key Repository Map
- [`apps/backend/data/`](./apps/backend/data) — Official Set 19 CDragon pack & Patch 19.2b mechanics/unlock overlay
- [`apps/backend/scripts/`](./apps/backend/scripts) — `cdragon_adapter.py`, `ingest_tft_set19.py`, historical smoke test
- [`apps/backend/app/`](./apps/backend/app) — FastAPI routes, NetworkX Knowledge Graph, exact-stat `QueryRouter`, RRF retrieval
- [`apps/frontend/`](./apps/frontend) — React + TypeScript + Tailwind v4 `Hexline` UI, `UnitStatsGrid`, `UnlockBadge`, Feature Flags
- [`supabase/migrations/`](./supabase/migrations) — pgvector HNSW schema & `0005_rag2_entity_filter_and_rrf.sql`
- [`n8n/workflows/`](./n8n/workflows) — `patch_monitor.json`, `patch_check.json`, `obsidian_ingest.json`
- [`PRODUCT.md`](./PRODUCT.md) & [`DESIGN.md`](./DESIGN.md) — `Hexline` product register & Prismatic Tour Backstage tokens
