# Hexline — Tactical Companion for TFT (Set 19: Prismatic Tour · Patch 19.2b)

[![Hexline CI](https://github.com/lhcaps/TFT-CHATBOX/actions/workflows/ci.yml/badge.svg)](https://github.com/lhcaps/TFT-CHATBOX/actions/workflows/ci.yml)

**Live Demo (Zero Setup):** [https://hexline-iota.vercel.app](https://hexline-iota.vercel.app)

> **VNG ZingPlay Game Studios · GPOF 2027 Portfolio Showcase**
> Out-of-game tactical companion for *Teamfight Tactics* **Set 19: Prismatic Tour (Patch 19.2b)** featuring **3 interconnected tools (`Codex | Coach | Builder`)**, **Clean Architecture** across frontend & backend, full bilingual **EN / VI** official Riot **CommunityDragon** metadata with **318 local HD WebP icons**, a **32-Unlock live indicator engine**, **Hero HP/Gold HUD**, **Seamless Local AI Agent Bridge (`board_context` + `position_action` + Ollama streaming)**, **NetworkX Knowledge Graph**, **Supabase pgvector RRF hybrid search**, and **n8n** patch monitoring.

![Hexline Builder View — Hero HP/Gold HUD & 32-Unlock System (1440×900)](./docs/assets/demo-builder-desktop.png)

| Ultrawide Builder (`2560×1440`) | Codex View (`1440×900`) | Mobile (`375×812`) |
| :---: | :---: | :---: |
| ![Hexline Ultrawide Builder](./docs/assets/demo-builder-2560.png) | ![Hexline Codex Mode](./docs/assets/demo-chat-desktop.png) | ![Hexline Mobile View](./docs/assets/demo-mobile.png) |

> **Riot Games TFT Policy Compliance:** Unofficial fan/study project with zero Riot Games affiliation (product name **Hexline** deliberately avoids Riot/TFT trademarks). Strictly out-of-game: **no in-game overlay, no live opponent scouting, no screen reading, and no automated action macros**. Coach mode frames advice as options with trade-offs rather than dictating a single move.

---

## 1. Three Interconnected Modes (`Codex | Coach | Builder`)

| Mode | Purpose | Key Capabilities |
|---|---|---|
| **`Builder`** (default) | Zero-Scroll `100dvh` TFT HUD (`375px–2560px`) | **Hero HP Card** (`clamp(24px–34px)`, dynamic Emerald/Amber/Crimson bar, `~X mạng`, Verdict) & **Hero Gold Pod** (`clamp(22px–32px)`, `-1/+1/+5`, `+Xg lợi tức`, `W/L` Streak, `5` Interest Pillars); **32-Unlock live indicator engine** (Tray `Khóa` filter + single-node CSS padlock pips, unclipped Hex/Bench lock & cyan catalyst dots, Popover Unlock Box w/ `+ Thêm mồi` & `Đã mở khóa` toggle, Right Rail **`Ghép Đồ | Khắc Chế | Mở Khóa`** tab wired into `rollOddsEngine`); **318 HD WebP icons (`1.28 MiB`)**, **Real `VN2 Cao Thủ · n=320` snapshot**, **5 Consumables**, **36 Radiant pairs**, **Deep Augment Inspector**, **6 Positioning Presets**, and **`Coach Cao Thủ`** drawer. |
| **`Codex`** (`Graph + RRF`) | Bilingual lookup & verification | Quick-browse strip (`Units 94`, `Traits 50`, `Items 158`, `Augments 391`, `Unlocks 32`, `Patch 19.2b`), EN/VI diacritic-insensitive autocomplete, 10 deterministic intents (Champion Comparison, Meta Comps, Component Reverse Crafting, Deep Dive w/ `1★–4★` scaling & `Catalyst -> Unlocks`, Items, Traits w/ rosters, Augments, Unlocks/Patch diff, Honest Out-of-Set fallback). |
| **`Coach`** | Situational decision engine + Local AI Bridge | Collapsible `CoachSpotBar` (`Stage`, `Tempo`, `Plan`, 4-slot Component Bag + imported Builder board badge). In `LOCAL` mode, attaches full structured `board_context` to `/api/chat`, streams `meta -> citation_start -> token -> citation_end -> done`, parses inline `position_action` JSON into 1-click `Áp dụng xếp bài`, and gracefully falls back to the Offline Challenger Engine if Ollama is unavailable. |

> **Backend API Compatibility:** Internal `/api/chat` contract keeps `mode: 'normal' | 'rag' | 'coach'` intact. New `board_context` and `lang` fields are optional so legacy clients remain 100% compatible.

---

## 2. Clean Architecture Map & ADRs

Both frontend and backend enforce strict layer boundaries verified automatically in CI:

```text
apps/frontend/src/
  domain/
    entities/          # Pure TS contracts (tft, builder, match, unlock, tacticalContext, chat)
    rules/             # 12 pure-TS engines (unlockEngine, rollOddsEngine, econEngine, boardRules, ...)
    __tests__/         # runDomainTests.ts (13 tests + domain boundary guard)
  application/         # challengerCoach, serializeTacticalContext, demoEngine, demoData, compParser
  infrastructure/      # api/ (chat, sessions), loaders/ (set19Full, vn2Snapshot), storage/ (boardCodec, featureFlags)
  presentation/        # features/{builder,codex,coach}/ + shared/ (ChatShell, MessageList, Composer, ui/, hooks/)

apps/backend/app/
  domain/              # models.py (pure Pydantic/dataclasses), ports.py (Protocols), prompts.py
  application/         # query_router.py (query + board_context KG extraction), chat_service.py (SSE streaming)
  infrastructure/      # config.py, db.py, graph/, vector/, llm/ (adapters)
  presentation/        # routes/ (FastAPI routers) + app/main.py composition root
```

### Architecture Decision Records ([`docs/ADR/`](./docs/ADR))
- [ADR-0001: Graph-First RAG for Zero-Hallucination Numeric Stats](./docs/ADR/0001-graph-first-rag-zero-hallucination.md)
- [ADR-0002: Weak-PC Performance Budget & Zero-Scroll 100dvh HUD](./docs/ADR/0002-weak-pc-performance-budget.md)
- [ADR-0003: Pure TypeScript Domain Layer over Rust/WASM](./docs/ADR/0003-pure-ts-domain-over-rust-wasm.md)
- [ADR-0004: Riot TFT Policy Compliance & Match-V1 ETL Architecture](./docs/ADR/0004-riot-policy-and-match-v1-etl.md)

---

## 3. Official Bilingual Set 19 Data Coverage (Patch 19.2b)

| Dataset Dimension | Verified Count | Source |
|---|---|---|
| **Champions** | **94** (`15×1g, 18×2g, 16×3g, 22×4g, 19×5g, 4×7g`) incl. dual Akali (`akali_kda`, `akali_true_damage`) | CDragon `en_us.json` + `vi_vn.json` (joined by `apiName`) |
| **Core Stats & Scaling** | **0 nulls** (`armor`, `mr`, `ad`, `attackSpeed`, `mana`, `range`, `critChance`); resolved `1★–4★` ability scaling | [`set19_full_demo.json`](./apps/frontend/public/data/set19_full_demo.json) (**597.6 KiB**, lazy-loaded) |
| **Traits** | **50** (13 Bands, 14 Classes, 21 Solo Artists, 2 Systems) w/ per-breakpoint effects & unit rosters | CDragon `en_us.json` + `vi_vn.json` |
| **Items** | **158** (`10` components · `52` combined · `44` radiants · `31` artifacts · `21` emblems) | Reverse-craft matrix & `21/21` emblem trait links |
| **Augments** | **391** (incl. `9` Prismatic Tour & `7` Hero augments) | CDragon `DA_` namespace |
| **Champion Unlocks** | **32 / 32** EN + VI quests + live progress evaluator + `Catalyst -> Unlocks` reverse links | [`tft_set19_mechanics_19_2b.json`](./apps/backend/data/tft_set19_mechanics_19_2b.json) |
| **Prismatic Tour Quests** | **5 / 5** (Heartsteel, Ionic Spark, K/DA, Pentakill, True Damage) | EN + VI |
| **Official Icons** | **318 HD local WebP (`1.28 MiB`, `?v=2`)** (`160×160` champs · `96×96` items/augs · `64×64` traits) | `brokenIcons: 0` |
| **Challenger Encyclopedia** | **8 bilingual chapters** synced to `econEngine` & `rollOddsEngine` | [`tftEncyclopedia.ts`](./apps/frontend/src/domain/rules/tftEncyclopedia.ts) |
| **Real `VN2` Challenger Snapshot** | **40 Ranked Set 19 matches / 320 boards** (`26` comps, `69` units w/ finished items, zero PUUIDs/keys) | [`vn2_challenger_snapshot.json`](./apps/frontend/public/data/vn2_challenger_snapshot.json) |

---

## 4. Verified Results & Honest Status

| Check | Result | Evidence |
|---|---|---|
| **Backend Suite (`pytest`)** | **39 / 39 PASS** (0.81s, incl. AST boundary guards + 5 mocked-Ollama Local AI E2E tests) | [`test_architecture_boundaries.py`](./apps/backend/tests/test_architecture_boundaries.py), [`test_local_ai_integration.py`](./apps/backend/tests/test_local_ai_integration.py) |
| **Pure-TS Domain + Boundary Tests** | **13 / 13 PASS** (incl. 32-unlock engine, `rollOddsEngine` lock gate, `boardCodec` round-trip, boundary guard) | [`runDomainTests.ts`](./apps/frontend/src/domain/__tests__/runDomainTests.ts) |
| **Historical Set 17 smoke test (pre-migration baseline)** | **75 / 75 PASS** (`qwen3:8b` + `qwen3-embedding:4b`, 1716s; `gpu_available: false`) | [`smoke_test_results.json`](./apps/backend/scripts/smoke_test_results.json) |
| **Frontend `tsc` + `vite build`** | Exit `0`, **0 warnings** (`index.js` **`127.54 kB / 35.52 kB gzip`**, `domain-rules` `81.98 kB`, `codex-app` `82.79 kB`) | [`apps/frontend/`](./apps/frontend) |
| **6-Viewport CDP QA (`375px–2560px`)** | **Basic `DOM 753` (`<1,000`), `brokenIcons: 0`, `overlaps: 0`, `scrollH == innerH` on desktop, `0` errors/blur** | [`docs/QA_VERIFICATION_REPORT.md`](./docs/QA_VERIFICATION_REPORT.md) |
| **Docker Compose validation** | `docker compose -f infra/docker-compose.yml config --quiet` exit `0` | [`infra/docker-compose.yml`](./infra/docker-compose.yml) |
| **GitHub Actions CI** | `backend-ci` + `frontend-ci` configured (typecheck, domain tests, build, hygiene grep) | [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) |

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
4. **Apply Supabase migrations `0001..0006`, then ingest Set 19 into pgvector (`VECTOR(1024)`):**
   ```powershell
   .\.venv\Scripts\python.exe -B apps/backend/scripts/ingest_tft_set19.py
   ```
5. **Launch low-RAM Docker Compose (backend `512m`, n8n `512m`, frontend `256m`):**
   ```powershell
   docker compose -f infra/docker-compose.yml up -d --build
   # Open http://localhost:3001/?mode=local (header automatically shows LOCAL · <model>)
   ```

### Run Verification Suite
```powershell
.\.venv\Scripts\python.exe -B -m pytest apps/backend/tests -v
cd apps/frontend; .\node_modules\.bin\tsc.cmd --noEmit; npm run build
```
