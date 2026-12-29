# QA_VERIFICATION_REPORT.md — Hexline (Set 19: Prismatic Tour · Patch 19.2b)

> **Executed:** 2026-12-29 (UTC+7) inside `D:\Study\Project\TFT-Chatbox` (zero writes to `C:\`)
> **Brand:** `Hexline` | **Active Set:** Set 19: Prismatic Tour (`Patch 19.2b` hotfix, Dec 18, 2026)

---

## 1. Official CommunityDragon Set 19 Data Integrity

| Metric | Verified Count | Notes |
|---|---|---|
| **Champions** | **94** | Exact distribution: `15×1c, 18×2c, 16×3c, 22×4c, 19×5c, 4×7c` (Baron Nashor, Rakan, Smeech, Sona); dual Akali disambiguated (`akali_kda`, `akali_true_damage`) |
| **Core stats nulls** | **0** | `armor`, `mr`, `ad`, `attackSpeed`, `mana`, `range` non-null across all 94 units (`hp: None` only on 4 Riot-encoded special units: `sona`, `tibbers`, `locke`, `shyvana`) |
| **Traits** | **50** | 13 Bands, 14 Classes, 21 Solo Artists, 2 Systems (`Ionic Spark` band vs item collision fixed via `item_ionic_spark` node ID) |
| **Items & Augments** | **10** components · **52** combined · **44** radiants · **31** artifacts · **21** emblems · **391** augments | Extracted cleanly from `DA_` namespace in `en_us.json` (`vi_vn.json` cached alongside) |
| **Champion Unlocks** | **32 / 32** | Every unlock ID and `api_name` maps 1:1 to a live Set 19 graph node |
| **Prismatic Tour Quests** | **5 / 5** | Heartsteel, Ionic Spark, K/DA, Pentakill, True Damage |
| **Patch 19.2b spot-checks** | **PASS** | Annie `ShieldAP` `300/350/475` (`4*: 700`), Jax `APDamage` `190/285/450` (`EDM: 42/63/100`), Aphelios `AD=65`, Dr. Mundo `ARM/MR=65`, Baron Nashor `HP=2500, AD=140` |

---

## 2. Automated Backend & Static Checks

| Check | Result |
|---|---|
| `py_compile` across backend + Set 19 scripts | **PASS** (exit 0) |
| `pytest apps/backend/tests -v` (Python 3.11 `.venv`) | **24 / 24 PASS** (0.61s) — covers Set 19 graph, 94-unit stats, 32 unlocks, `Ionic Spark` collision regression, `QueryRouter` exact-stat injection, SQL RRF migration, SSE order, single retrieval, API auth |
| Historical Set 17 smoke test (pre-migration baseline) | **75 / 75 PASS** (`qwen3:8b` + `qwen3-embedding:4b`, `1716.0s`, `gpu_available: false` recorded in [`smoke_test_results.json`](../apps/backend/scripts/smoke_test_results.json)) |
| Supabase migrations `0001..0005` (`VECTOR(N)`) | **PASS** — `0001_initial_schema.sql`, `0002_create_function.sql`, `0003_hybrid_search_tft_patch.sql`, and `0005_rag2_entity_filter_and_rrf.sql` consistently use `VECTOR(1024)` for `qwen3-embedding:0.6b` on a fresh DB |
| n8n JSON strict parse (4 workflows) | **PASS** (0 duplicate keys) |
| `docker compose -f infra/docker-compose.yml config --quiet` | **PASS** (exit 0, low-RAM limits & log rotation) |
| Secret audit (`git log -p -- infra/.env`) | **PASS** (0 real secrets/webhooks committed; `infra/.env` untracked) |

---

## 3. Frontend Build & Anti-Slop Scan

| Check | Result |
|---|---|
| `tsc --noEmit` | **PASS** (exit 0) |
| `vite build` | **PASS** (`dist/assets/index-r0jahBgv.css` 34.56 kB, JS 408.95 kB) |
| Anti-slop grep (`purple-`, `h-screen`, `justify-content-between`, `'Inter'`, `repeat: Infinity`, `—`) | **0 UI violations** |

---

## 4. Headless Chrome CDP QA (`http://127.0.0.1:4173/`, isolated `.tmp/chrome`)

| Breakpoint | View | `scrollWidth / clientWidth` | Overflow | Result |
|---|---|---|---|---|
| `1440×900` | RAG (`demo-chat-desktop.png`) | `1440 / 1440` | `False` | **PASS** (`Hexline`, `Patch 19.2b`, `Baron Nashor` 7-cost `UnitStatsGrid` + `UnlockBadge`, `Annie`, `rawJsonLeaked=False`) |
| `1280×800` | Coach (`demo-coach-desktop.png`) | `1280 / 1280` | `False` | **PASS** (`K/DA Akali` vs `True Damage Akali`, `NEXT` docked above composer) |
| `1440×900` | EmptyState (`demo-empty-desktop.png`) | `1440 / 1440` | `False` | **PASS** (`Ask Hexline anything about Set 19.`, 4 starter prompts) |
| `768×1024` | Tablet RAG | `768 / 768` | `False` | **PASS** |
| `375×812` | Mobile (`demo-mobile.png`) | `375 / 375` | `False` | **PASS** (4×2 `UnitStatsGrid`, crisp placeholder, zero clipping) |

- **Demo console errors:** `0`
- **Demo failed network requests:** `0`
- **7-cost live Demo streaming check (Baron + Sona `Untargetable`):** **PASS**

---

## 5. Honest Local Runtime Status
- **Docker Desktop daemon:** Stopped on host; Compose validated structurally via `docker compose config --quiet`.
- **Portable Ollama (`.tools/ollama/ollama.exe`):** Not downloaded yet on host; ready to run via `.\scripts\start-local-ollama.ps1 -PullDefaults`.
- **1-command Set 19 pgvector ingestion (once Supabase + Ollama are up):**
  ```powershell
  .\.venv\Scripts\python.exe -B apps/backend/scripts/ingest_tft_set19.py
  ```
