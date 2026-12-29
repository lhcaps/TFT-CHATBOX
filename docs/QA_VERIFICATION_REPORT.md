# QA_VERIFICATION_REPORT.md — Hexline (Set 19: Prismatic Tour · Patch 19.2b)

> **Executed:** 2026-12-29 (UTC+7) inside `D:\Study\Project\TFT-Chatbox` (zero writes to `C:\`)
> **Brand:** `Hexline` | **Active Set:** Set 19: Prismatic Tour (`Patch 19.2b` hotfix, Dec 18, 2026) | **Modes:** `Codex | Coach | Builder` (EN/VI bilingual)

---

## 1. Official Bilingual CommunityDragon Set 19 Data Integrity

| Metric | Verified Count | Notes |
|---|---|---|
| **Champions** | **94** | Exact distribution: `15×1g, 18×2g, 16×3g, 22×4g, 19×5g, 4×7g` (Baron Nashor, Rakan, Smeech, Sona); dual Akali (`akali_kda`, `akali_true_damage`) |
| **Core stats nulls** | **0** | `armor`, `mr`, `ad`, `attackSpeed`, `mana`, `range` non-null across all 94 units (`hp: null` only on 4 Riot-encoded special units: `sona`, `tibbers`, `locke`, `shyvana`) |
| **Traits** | **50** | 13 Bands, 14 Classes, 21 Solo Artists, 2 Systems; per-breakpoint resolved effects (`Prodigy: (3) 3 Mana Regen`) and unit rosters (3 empty-roster shop/augment traits: `mystical_instrument`, `rising_star`, `superstar`) |
| **Items** | **158** | `10` components + `52` combined + `44` radiants + `31` artifacts + `21` emblems (`21/21` emblems linked via `grantsTraitId`; `recurve_bow` maps to `12` reverse crafts) |
| **Augments** | **391** | Includes `9` Prismatic Tour augments and `7` Hero augments |
| **Champion Unlocks** | **32 / 32** | EN + VI quests & tips; reverse catalyst links (`malzahar -> baron_nashor`, `xayah -> wukong/janna/lee_sin`, `annie -> tibbers`, `ziggs -> kobuko`, `alune/yone -> aphelios`) |
| **Prismatic Tour Quests** | **5 / 5** | Heartsteel, Ionic Spark, K/DA, Pentakill, True Damage (EN + VI) |
| **Bilingual `viName` coverage** | **> 95%** | Joined strictly by `apiName` across `cdragon_tft_en_us.json` + `cdragon_tft_vi_vn.json` |
| **Template & copy leaks** | **0** | Zero `@var@`, `%i:...%`, `<br>`, or em-dash leaks across the entire dataset |
| **HTTP 200 icon spot-check** | **4 / 4 PASS** | `baron_nashor`, `arcanist`, `adaptive_helm`, `heartsteel_prismatic_tour` all returned HTTP `200` on `raw.communitydragon.org/latest/game/` |
| **Exported lazy dataset** | **609,359 bytes (595.1 KiB)** | [`apps/frontend/public/data/set19_full_demo.json`](../apps/frontend/public/data/set19_full_demo.json) (shrunk from 677 KB after switching to local WebP paths) |
| **Local `64×64` WebP icons** | **318 / 318 valid** | `94` champions + `50` traits + `158` items + `16` featured augments (`apps/frontend/public/icons/**/*.webp`, `RIFF/WEBP` verified by pytest) |
| **Riot `TFT-MATCH-V1` ETL scaffold** | **Dry-run PASS** | [`0006_tft_match_stats.sql`](../supabase/migrations/0006_tft_match_stats.sql) + [`riot_match_pipeline.py`](../apps/backend/scripts/riot_match_pipeline.py) (16 synthetic participants normalized; zero fake live stats) |

---

## 2. Automated Backend & Static Checks

| Check | Result |
|---|---|
| `export_demo_index.py` | **PASS** (exit 0, HTTP 200 spot-checks + leak assertions) |
| `pytest apps/backend/tests -v` (Python 3.11 `.venv`) | **31 / 31 PASS** (0.73s) — incl. `test_local_webp_icons_exist_and_valid` (318 WebPs) + `test_riot_match_pipeline.py` (dry-run & 0006 migration) |
| `runBuilderTests.ts` (Pure-TS TFT Engines) | **11 / 11 PASS** — `smartSearch` (typos/aliases/VI diacritics), `augmentClassifier` (391 augs + `+1` trait + effective stats), `econEngine`, `rollOddsEngine`, `benchEngine`, `positioningEngine` (6 presets + `hp: null`), `boardRules` (36 Radiant pairs, Unique guard, bag hash), `consumablesEngine`, `tftEncyclopedia` (8 chapters) |
| Historical Set 17 smoke test (pre-migration baseline) | **75 / 75 PASS** (`qwen3:8b` + `qwen3-embedding:4b`, `1716.0s`, `gpu_available: false` recorded in [`smoke_test_results.json`](../apps/backend/scripts/smoke_test_results.json)) |
| Supabase migrations `0001..0005` (`VECTOR(1024)`) | **PASS** — ready for `qwen3-embedding:0.6b` on a fresh DB |
| n8n JSON strict parse (4 workflows) | **PASS** (0 duplicate keys) |
| `docker compose -f infra/docker-compose.yml config --quiet` | **PASS** (exit 0) |
| Secret audit (`git log -p -- infra/.env`) | **PASS** (0 real secrets/webhooks committed; `infra/.env` untracked) |

---

## 3. Frontend Build & Anti-Slop Scan

| Check | Result |
|---|---|
| `tsc --noEmit` | **PASS** (exit 0) |
| `vite build` | **PASS** (`index.html` 1.09 kB, CSS `54.51 kB / 10.12 kB gzip`, JS `649.85 kB / 199.79 kB gzip`, `dist/data/set19_full_demo.json` `609,359 bytes`) |
| External DnD libraries | **0 KB** (native HTML5 DnD + 1-click/tap hybrid) |
| `backdrop-filter: blur` on Builder/Coach | **0** (solid Obsidian surfaces) |
| Live DOM node count | **675** (`Basic` default, gate `< 1,000`) / **819** (`Pro`, gate `< 1,200`) / **782** (populated post-sim) |
| Cost-unit / template hygiene | **0** `1c..7c` UI leaks, **0** em dashes, **0** AI filler phrases |
| Interaction timing (4 rapid clicks) | **6.4 ms** |
| Stories 20–24 Features | **PASS** (318 local `64×64` WebP icons `brokenIcons: 0`, `smartSearch` typo `"hedg fund"` -> `Quỹ Phòng Hộ`, Augment Inspector `Cap: 100g` + `2-1/3-2` amber cues, `Duplicator x2` -> `Gộp Annie -> 2★`, `Anvil` + `Nâng Ánh Sáng` (`radiant_sunfire_cape`) + `Magnetic Remover`, `Cấp 6` XP bar + `Mua XP -4g` + `Đổi lại -2g`, `20 HP -> ALL-IN` citing `<30 HP` rule, `Codex` Encyclopedia VI reply) |
| Builder v2 Scenario A (VI, Basic) | **PASS** (`Elise` + `Bow/Tear/Vest` -> Playbook Strip `99%`, Smart Slam `Trượng Hư Vô` + `Đi chợ: Đai Khổng Lồ -> Áo Choàng Lửa`, `Áp Dụng Vòng 4`, deduped Traits, `+1 Mốc`, 3 Utility badges) |
| Builder v2 Scenario B (Pro) | **PASS** (`Augments` capped at `36`, native-trait Emblem collision guard on `Elise`, `Item Transfer` toast, `Undo Ctrl+Z`, `#b=...` share hash 125 chars reload restoration) |
| Builder v2 Scenario C (Floating Challenger Coach) | **PASS** (instant 3-line briefing `Đồ & Đi Chợ`, `Bàn & Tộc`, `Nhịp Vòng`, zero AI filler, live Q&A with rendered bold text) |
| Builder v2 Responsive (`1440/1280/768/375px`) | **PASS** (`0` overflow, `0` console errors, `0` JS exceptions, `125/125` images loaded `0` broken on desktop, `688` DOM nodes on mobile/tablet) |
| Legacy `set19Index.ts` | Removed after migrating cleanly to lazy `set19FullLoader.ts` |
| Backend API contract | Preserved `Mode = 'normal' | 'rag' | 'coach'` untouched on `/api/chat`; UI maps `Codex | Coach | Builder` cleanly |

---

## 4. Headless Chrome CDP QA (`http://127.0.0.1:4173/`, isolated `.tmp/chrome`)

| Check / Breakpoint | View | `scrollWidth / clientWidth` | `<GameIcon>` (Loaded / Fallback) | Result |
|---|---|---|---|---|
| `1440×900` | `Codex` seeded (`demo-chat-desktop.png`) | `1440 / 1440` | `4 / 0` (peak `34 / 0`) | **PASS** (`Baron Nashor` 7c + `Annie` + `Adaptive Helm`, `Graph + RRF`, `Units 94..Patch 19.2b` strip, `AS on Cast`) |
| `1440×900` | `Codex` autocomplete (`malz`) | `1440 / 1440` | `>= 1` match | **PASS** |
| `1440×900` | `Codex` 8 bilingual VI/EN prompts | `1440 / 1440` | up to `34 / 0` | **PASS** (Meta Comps, Recurve Bow reverse craft, Radiant Adaptive Helm, Malzahar Catalyst->Baron, K/DA roster, Prismatic Tour augments, Annie vs Jax, Aatrox out-of-set) |
| `1440×900` | `Coach` (`demo-coach-desktop.png`) | `1440 / 1440` | `11 / 0` | **PASS** (`CoachSpotBar` `4-2 + Contested + Tear/Rod/Bow`, `PRIMARY / OPTION 2 / PIVOT FALLBACK / RISK`) |
| `1440×900` | `Builder` TFT HUD (`demo-builder-desktop.png`, `2-1 -> 5-1` sim) | `1440 / 1440` | `brokenIcons: 0`, `DOM 675 / 782` | **PASS** (`318` local WebPs, `Quỹ Phòng Hộ` C10, `Annie 2★`, `radiant_sunfire_cape`, `ALL-IN <30 HP`, `0` console/JS errors) |
| `2560×1440` | `Builder` Ultrawide (`demo-builder-2560.png`) | `2560 / 2560` | `brokenIcons: 0`, `DOM 782` | **PASS** (TFT muscle-memory 3-col arena + Interest Pillars + Shop/Econ Dock, `0` overflow) |
| `1920×1080` | `Builder` FHD | `1920 / 1920` | `brokenIcons: 0`, `DOM 782` | **PASS** (`0` overflow, `0` `1c..7c` leaks) |
| `1280×800` | `Builder` Laptop | `1280 / 1280` | `brokenIcons: 0`, `DOM 782` | **PASS** (`0` overflow, `0` `1c..7c` leaks) |
| `768×1024` | `Builder` Tablet | `768 / 768` | `brokenIcons: 0`, `DOM 782` | **PASS** (`0` overflow, `0` `1c..7c` leaks) |
| `375×812` | Mobile (`demo-mobile.png`) | `375 / 375` | `brokenIcons: 0`, `DOM 782` | **PASS** (wrapped stage timeline + rails + hex grid, zero overflow) |

- **Console errors:** `0`
- **Uncaught JS exceptions:** `0`
- **Template / raw JSON leaks (`@var@`, `%i:...%`, `{"type":`):** `0`

---

## 5. Honest Local Runtime Status
- **Docker Desktop daemon:** Stopped on host; Compose validated structurally via `docker compose config --quiet`.
- **Portable Ollama (`.tools/ollama/ollama.exe`):** Ready to run via `.\scripts\start-local-ollama.ps1 -PullDefaults`.
- **1-command Set 19 pgvector ingestion (once Supabase + Ollama are up):**
  ```powershell
  .\.venv\Scripts\python.exe -B apps/backend/scripts/ingest_tft_set19.py
  ```
