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
| **Exported lazy dataset** | **677,847 bytes (662.0 KiB)** | [`apps/frontend/public/data/set19_full_demo.json`](../apps/frontend/public/data/set19_full_demo.json) |

---

## 2. Automated Backend & Static Checks

| Check | Result |
|---|---|
| `export_demo_index.py` | **PASS** (exit 0, HTTP 200 spot-checks + leak assertions) |
| `pytest apps/backend/tests -v` (Python 3.11 `.venv`) | **28 / 28 PASS** (0.57s) — incl. `test_builder_playbooks_and_slam_ids_exist_in_full_demo` + `test_chat_request_image_base64_and_build_messages` |
| `runBuilderTests.ts` (Pure-TS TFT Engines) | **7 / 7 PASS** — `augmentClassifier` (391 augs), `econEngine` (Set 10+ streak/interest/damage/XP), `rollOddsEngine` (Binomial + 7g guard), `benchEngine` (merge + sell-for-interest protections), `positioningEngine` (6 presets + `hp: null`), `boardRules` (hash codec w/ `star` + `bench`) |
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
| `vite build` | **PASS** (`index.html` 1.09 kB, CSS `50.70 kB / 9.57 kB gzip`, JS `603.09 kB / 183.97 kB gzip`, `dist/data/set19_full_demo.json` `677,847 bytes`) |
| External DnD libraries | **0 KB** (native HTML5 DnD + 1-click/tap hybrid) |
| `backdrop-filter: blur` on Builder/Coach | **0** (solid Obsidian surfaces) |
| Live DOM node count | **640** (`Basic` default, gate `< 1,000`) / **777** (`Sổ Ván Đấu` + 9-slot Bench ON, gate `< 1,150`) |
| Cost-unit / template hygiene | **0** `1c..7c` UI leaks, **0** em dashes, **0** AI filler phrases |
| Interaction timing (4 rapid clicks) | **6.4 ms** |
| Stories 16–19 Features | **PASS** (`1g..7g` gold units, Champion Star-Up `1★..4★` + `Shift+Click`, `Sổ Ván Đấu` HP/gold/interest/Set 10+ streak/Win-Loss `2-1 -> 2-2 -> 2-3`, 9-slot Bench + `Bán` + `Gộp X★` + Roll Odds `%` w/ `Tranh 3 bản`, 6 Positioning Presets, Enemy Threat counter + `Áp dụng xếp bài`, manual VOD screenshot upload hook w/ honest `DEMO` Vision notice) |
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
| `1440×900` | `Builder` (`demo-builder-desktop.png`, `Basic` + `Sổ Ván Đấu`) | `1440 / 1440` | `shellW: 1434`, `DOM 640 / 777` | **PASS** (100% VI traits, `1g..7g`, `Win -> 2-2`, `Loss -> 2-3`, 6 Positioning Presets, `Tranh 3 bản`, `Áp dụng xếp bài`, `0` console/JS errors) |
| `2560×1440` | `Builder` Ultrawide (`demo-builder-2560.png`) | `2560 / 2560` | `shellW: 2400`, `DOM 783` | **PASS** (fluid 3-col arena, centered 9-slot Bench + `Bán`, 0 overflow) |
| `1920×1080` | `Builder` FHD | `1920 / 1920` | `shellW: 1914`, `DOM 783` | **PASS** (`0` overflow, `0` `1c..7c` leaks) |
| `1280×800` | `Builder` Laptop | `1280 / 1280` | `shellW: 1274`, `DOM 783` | **PASS** (`0` overflow, `0` `1c..7c` leaks) |
| `768×1024` | `Builder` Tablet | `768 / 768` | `shellW: 762`, `DOM 783` | **PASS** (`0` overflow, `0` `1c..7c` leaks) |
| `375×812` | Mobile (`demo-mobile.png`) | `375 / 375` | `shellW: 369`, `DOM 783` | **PASS** (clean stacked telemetry + traits + hex grid, zero overflow) |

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
