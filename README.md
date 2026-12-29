# Hexline — Tactical Companion for TFT (Set 19: Prismatic Tour · Patch 19.2b)

**Live Demo (Zero Setup):** [https://hexline-iota.vercel.app](https://hexline-iota.vercel.app)

> **VNG ZingPlay Game Studios · GPOF 2027 Portfolio Showcase**
> Out-of-game tactical companion for *Teamfight Tactics* **Set 19: Prismatic Tour (Patch 19.2b)** featuring **3 interconnected tools (`Codex | Coach | Builder`)**, full bilingual **EN / VI** official Riot **CommunityDragon** metadata with live icons, a **NetworkX Knowledge Graph**, **Supabase pgvector RRF hybrid search**, local **Ollama** LLMs, and **n8n** patch monitoring — plus a zero-setup **Recruiter Demo Mode**.

![Hexline Codex View — Patch 19.2b & Baron Nashor 7-Cost](./docs/assets/demo-chat-desktop.png)

| Coach Spot Engine (`1440×900`) | Zero-LLM Squad Builder (`1440×900`) | Mobile Codex (`375×812`) |
| :---: | :---: | :---: |
| ![Hexline Coach Mode](./docs/assets/demo-coach-desktop.png) | ![Hexline Builder Mode](./docs/assets/demo-builder-desktop.png) | ![Hexline Mobile View](./docs/assets/demo-mobile.png) |

> **Riot Games TFT Policy Compliance:** Unofficial fan/study project with zero Riot Games affiliation (product name **Hexline** deliberately avoids Riot/TFT trademarks). Strictly out-of-game: **no in-game overlay, no live opponent scouting, no screen reading, and no automated action macros**. Coach mode frames advice as options with trade-offs rather than dictating a single move.

---

## 1. Three Interconnected Modes (`Codex | Coach | Builder`)

| Mode | Purpose | Key Capabilities |
|---|---|---|
| **`Codex`** (`Graph + RRF`) | Bilingual lookup & verification | Quick-browse strip (`Units 94`, `Traits 50`, `Items 158`, `Augments 391`, `Unlocks 32`, `Patch 19.2b`), EN/VI diacritic-insensitive autocomplete, 10 deterministic intents (Champion Comparison, Meta Comps, Component Reverse Crafting, Deep Dive w/ `1★–4★` scaling & `Catalyst -> Unlocks`, Items, Traits w/ rosters, Augments, Unlocks/Patch diff, Honest Out-of-Set fallback). |
| **`Coach`** | Situational decision engine | Collapsible `CoachSpotBar` (`Stage`, `Tempo`, `Plan`, 4-slot Component Bag + imported Builder board badge). Scores Set 19 lines into `PRIMARY`, `OPTION 2`, `PIVOT FALLBACK`, and `Risk` trade-offs in EN or VI. |
| **`Builder`** (default) | Fluid 4×7 Hex Planner + Match Journal (`375px–2560px`) | Pure CSS `clip-path` staggered 4×7 hex grid (0 KB DnD libs, `640` DOM in `Basic`, `777` w/ `Sổ Ván Đấu`, `0` blur), **Star-Up (`1★–4★`, `Shift+Click`)**, **10 verified Stage 2–5 playbooks**, **Smart Slam & Carousel**, **`+1 Mốc` trait closer**, **Utility scanner**, **`Sổ Ván Đấu` (`Match Mode`)** (HP/Gold/Set 10+ Streak/XP/Lives Left/Verdict, **9-slot Bench** + auto-merge + sell-for-interest solver + **Exact Binomial Roll Odds** w/ `7g` guard), **6 Positioning Presets**, Enemy Counter-Coach & manual post-game/VOD screenshot hook (honest `DEMO` notice; optional Ollama vision in `LOCAL`). |

> **Backend API Compatibility:** Internal `/api/chat` contract keeps `mode: 'normal' | 'rag' | 'coach'` intact. When `LOCAL` mode is active, a compact `Direct LLM` toggle beside the Composer exposes raw Ollama free-chat without taking a top-level tab slot.

---

## 2. Official Bilingual Set 19 Data Coverage (Patch 19.2b)

| Dataset Dimension | Verified Count | Source |
|---|---|---|
| **Champions** | **94** (`15×1g, 18×2g, 16×3g, 22×4g, 19×5g, 4×7g`) incl. dual Akali (`akali_kda`, `akali_true_damage`) | CDragon `en_us.json` + `vi_vn.json` (joined by `apiName`) |
| **Core Stats & Scaling** | **0 nulls** (`armor`, `mr`, `ad`, `attackSpeed`, `mana`, `range`, `critChance`); resolved `1★–4★` ability scaling | [`set19_full_demo.json`](./apps/frontend/public/data/set19_full_demo.json) (**662.0 KiB**, lazy-loaded) |
| **Traits** | **50** (13 Bands, 14 Classes, 21 Solo Artists, 2 Systems) w/ per-breakpoint effects & unit rosters | CDragon `en_us.json` + `vi_vn.json` |
| **Items** | **158** (`10` components · `52` combined · `44` radiants · `31` artifacts · `21` emblems) | Reverse-craft matrix & `21/21` emblem trait links |
| **Augments** | **391** (incl. `9` Prismatic Tour & `7` Hero augments) | CDragon `DA_` namespace |
| **Champion Unlocks** | **32 / 32** EN + VI quests + reverse `Catalyst -> Unlocks` links | [`tft_set19_mechanics_19_2b.json`](./apps/backend/data/tft_set19_mechanics_19_2b.json) |
| **Prismatic Tour Quests** | **5 / 5** (Heartsteel, Ionic Spark, K/DA, Pentakill, True Damage) | EN + VI |
| **Official Icons** | Live CDragon PNGs via `<GameIcon>` with clean monogram fallback | Verified HTTP 200 on `raw.communitydragon.org` |

---

## 3. Architecture (Zero-Hallucination Graph-First + RAG 2.0 + n8n)

```mermaid
flowchart LR
    U["Player / Reviewer (Hexline UI: Codex | Coach | Builder)"] --> FF{"Feature Flag\nDEMO vs LOCAL"}
    FF -- "DEMO (default)" --> D["Bilingual Set 19 Engine\n(lazy set19_full_demo.json, 662 KiB)"]
    FF -- "LOCAL (?mode=local)" --> API["FastAPI Backend\n(Single-Pass Retrieval + SSE)"]
    API --> R["QueryRouter\n(Exact Entity Matcher)"]
    R --> KG["NetworkX Knowledge Graph\n94 Units · 50 Traits · 32 Unlocks · 5 Quests"]
    R --> RAG["Supabase pgvector HNSW\nRRF Hybrid Search (1024-dim)"]
    KG -- "EXACT VERIFIED DATA" --> LLM["Ollama Local Runtime\nqwen3:4b + qwen3-embedding:0.6b"]
    RAG -- "Reranked Chunks" --> LLM
    CD["Riot CommunityDragon\nen_us.json + vi_vn.json"] --> AD["cdragon_adapter.py\n+ export_demo_index.py"]
    AD --> KG
    AD --> D
    N8N["n8n Patch Monitor\n(Bearer API Key)"] --> API
```

---

## 4. Verified Results & Honest Status

| Check | Result | Evidence |
|---|---|---|
| **Set 19 Backend Suite (`pytest`)** | **28 / 28 PASS** (0.57s, Python 3.11) | [`test_set19_exact_stats.py`](./apps/backend/tests/test_set19_exact_stats.py), [`test_graph.py`](./apps/backend/tests/test_graph.py) |
| **Pure-TS Builder Engine Tests** | **7 / 7 PASS** (391 augs, Econ/Streak, Binomial Roll Odds, Bench Merge/Sell, 6 Presets, Hash Codec) | [`runBuilderTests.ts`](./apps/frontend/src/builder/runBuilderTests.ts) |
| **Historical Set 17 smoke test (pre-migration baseline)** | **75 / 75 PASS** (`qwen3:8b` + `qwen3-embedding:4b`, 1716s; `gpu_available: false`) | [`smoke_test_results.json`](./apps/backend/scripts/smoke_test_results.json) |
| **Frontend `tsc` + `vite build`** | Exit `0`, JS `603.09 kB` (`183.97 kB` gzip), CSS `50.70 kB` (`9.57 kB` gzip), `0 KB` DnD libs | [`apps/frontend/`](./apps/frontend) |
| **Fluid 6-Viewport CDP QA** | **DOM `640` (`Basic`) / `777` (`Sổ Ván Đấu`), `0` overflow/errors/blur/`1c..7c` leaks** (`2560/1920/1440/1280/768/375px`) | [`docs/QA_VERIFICATION_REPORT.md`](./docs/QA_VERIFICATION_REPORT.md) |
| **n8n workflow JSON validation** | **4 / 4 valid**, 0 duplicate keys | [`docs/QA_VERIFICATION_REPORT.md`](./docs/QA_VERIFICATION_REPORT.md) |
| **Secret audit (`git log -p -- infra/.env`)** | **0 real secrets leaked**; `infra/.env` untracked | Repo hygiene pass |

---

## 5. Quick Start

### Option A — Zero-Setup Recruiter Demo Mode (No GPU / No Docker / No DB)
Open **[https://hexline-iota.vercel.app](https://hexline-iota.vercel.app)** directly, or build locally:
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
3. **Refresh Set 19 backend pack + bilingual demo JSON from live CommunityDragon:**
   ```powershell
   .\.venv\Scripts\python.exe -B apps/backend/scripts/cdragon_adapter.py --build-set19 --with-vi
   .\.venv\Scripts\python.exe -B apps/backend/scripts/export_demo_index.py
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
cd apps/frontend; .\node_modules\.bin\tsc.cmd --noEmit; npm run build
```

---

## Key Repository Map
- [`apps/backend/data/`](./apps/backend/data) — Official Set 19 CDragon pack & Patch 19.2b mechanics/unlock overlay
- [`apps/backend/scripts/`](./apps/backend/scripts) — `cdragon_adapter.py`, `export_demo_index.py`, `ingest_tft_set19.py`
- [`apps/backend/app/`](./apps/backend/app) — FastAPI routes, NetworkX Knowledge Graph, exact-stat `QueryRouter`, RRF retrieval
- [`apps/frontend/`](./apps/frontend) — React + TypeScript + Tailwind v4 `Hexline` UI (`Codex | Coach | Builder`, `<GameIcon>`, EN/VI)
- [`supabase/migrations/`](./supabase/migrations) — pgvector HNSW schema & `0005_rag2_entity_filter_and_rrf.sql`
- [`n8n/workflows/`](./n8n/workflows) — `patch_monitor.json`, `patch_check.json`, `obsidian_ingest.json`
- [`PRODUCT.md`](./PRODUCT.md) & [`DESIGN.md`](./DESIGN.md) — `Hexline` product register & Prismatic Tour Backstage tokens
