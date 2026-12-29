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
| **Exported lazy dataset** | **611,935 bytes (597.6 KiB)** | [`apps/frontend/public/data/set19_full_demo.json`](../apps/frontend/public/data/set19_full_demo.json) (local WebP `?v=2`, zero `1c..4c` leaks) |
| **Local HD WebP icons** | **318 / 318 valid (`1.28 MiB`)** | `94` champs (`160×160` q86) + `158` items (`96×96` q86) + `16` featured augs (`96×96` q86) + `50` traits (`64×64` q90) via `ImageOps.fit` LANCZOS |
| **Dual-Region `VN2 + KR` Challenger snapshot** | **280 matches / 2,240 boards** | [`challenger_meta_snapshot.json`](../apps/frontend/public/data/challenger_meta_snapshot.json) (`116.3 KiB`: `140 VN2 + 140 KR`, `28` canonical comps, `92` unit item profiles, `63` Item Trios, `85` co-occurrence matrices, zero PUUIDs/keys; Dec 18-29, 2026) |
| **Meta research & autonomous upgrades** | **3 new playbooks + 5 BIS updates** | [`META_RESEARCH_REPORT.md`](./META_RESEARCH_REPORT.md), Chapter 9 (`vn2_kr_challenger_meta`) in [`tftEncyclopedia.ts`](../apps/frontend/src/domain/rules/tftEncyclopedia.ts) |

---

## 2. Automated Backend & Static Checks

| Check | Result |
|---|---|
| `export_demo_index.py` | **PASS** (exit 0, HTTP 200 spot-checks + leak assertions) |
| `pytest apps/backend/tests -v` (Python 3.11 `.venv`) | **39 / 39 PASS** (0.75s) - incl. AST Clean Architecture boundary guards (`test_architecture_boundaries.py` 2/2), dual-region `CO_PLAYED_WITH` KG edges + trios/co-occurrence + zero PUUID/key hygiene (`test_riot_match_pipeline.py`), playbook ID checks, and mocked-Ollama Local AI E2E bridge (`test_local_ai_integration.py` 5/5) |
| `runDomainTests.ts` (Pure-TS Domain + Boundary) | **16 / 16 PASS** - Clean Architecture boundary guard, Story 34 true `0g` reset / 17 encounters / Golem emblems / Gold Sub / Prismatic Prelude / Radiant `40 HP` / auto-combine + Unique & Reforge guard / pre-indexed `smartSearch` / accurate empty Unlock badge (`0`), Story 32 encounters/3-augment advisor/spatula/flex partners, 9 encyclopedia chapters, 32-unlock evaluator + `rollOddsEngine` lock gate, `boardCodec` round-trip, `augmentClassifier`, `econEngine`, `benchEngine`, `positioningEngine`, `boardRules`, `consumablesEngine` |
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
| `vite build` | **PASS - 0 warnings** (`index.js` **`149.73 kB / 41.97 kB gzip`**, `ui-primitives` `11.17 kB / 4.05 kB gzip`, `domain-rules` `109.55 kB / 36.50 kB gzip`, `codex-app` `82.88 kB / 25.02 kB gzip`, `react-vendor` `159.46 kB`, `ui-vendor` `184.40 kB`, CSS `57.02 kB / 10.89 kB gzip`) |
| Shared `shadcn/ui` primitives & native `<select>` | **0 native `<select>`** across Builder/Codex/Coach; standardized `button`, `badge`, `input`, `popover`, `select` Combobox, `tabs` + LIFO `useDismissableLayer` (click-outside & `Esc`) |
| External DnD libraries | **0 KB** (native HTML5 DnD + direct `hexline/item-move` + `application/x-tft-shelf-component` drag + 1-click/tap hybrid) |
| `backdrop-filter: blur` on Builder/Coach/CitationModal | **0** (solid Obsidian surfaces) |
| Live DOM node count | **770** (Basic empty clean slate, gate `< 1,000`); **955** (populated board w/ bench, items, augments & flex partners) |
| Story 34 v3 Strict E2E Playtest (CDP) | **PASS** (true `0g` reset + hash clear + reload persistence + `Ctrl+Z` restores `44g`, Encounter Combobox search/categories/Esc/click-outside, `trainer_golems` +2 emblems w/ 0 board units, `prismatic_prelude` auto-filters Prismatic, `radiant_blessing` `40 HP` tick, hover `3` star hotkey `Jax ★★★` zero re-render via `useRef`, right-click Board <-> Bench swap, auto-combine `Tear + Rod -> Quyền Trượng Thiên Thần`, item conservation on `E` sell -> `Túi Đồ Hoàn Chỉnh (1)`, `Đội Hình 13`, accurate `Mở Khóa` badge, `0.08ms` avg rapid unit click latency) |
| Cost-unit / self-ad / template hygiene | **0** `1c..7c` leaks, **0** em dashes (`\u2014`) in `apps/frontend/src/` & `docs/META_RESEARCH_REPORT.md` |
| Interaction timing (4 rapid clicks) | **6.4 ms** |
| Stories 25–27 v2 Features | **PASS** (`160×160` HD portraits `minChampNaturalW: 160`, `VN2 Cao Thủ · n=320` live stats, unclipped `12px–13px` 1-click star badge `★★->★★★`, `24px–28px` equipped items w/ direct drag & right-click unequip, Portal-safe Champion/Augment popovers `unclipped: true`, single top-bar `Coach Cao Thủ` drawer zero overlap w/ `5g/7g`, zero-scroll `100dvh` desktop HUD) |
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
| `1440×900` | `Codex` seeded (`demo-chat-desktop.png`) | `1440 / 1440` | `4 / 0` (peak `34 / 0`) | **PASS** (`Baron Nashor` 7g + `Annie` + `Adaptive Helm`, `Graph + RRF`, `Units 94..Patch 19.2b` strip, `AS on Cast`) |
| `1440×900` | `Codex` autocomplete (`malz`) | `1440 / 1440` | `>= 1` match | **PASS** |
| `1440×900` | `Codex` 8 bilingual VI/EN prompts | `1440 / 1440` | up to `34 / 0` | **PASS** (Meta Comps, Recurve Bow reverse craft, Radiant Adaptive Helm, Malzahar Catalyst->Baron, K/DA roster, Prismatic Tour augments, Annie vs Jax, Aatrox out-of-set) |
| `1440×900` | `Coach` (`demo-coach-desktop.png`) | `1440 / 1440` | `11 / 0` | **PASS** (`CoachSpotBar` `4-2 + Contested + Tear/Rod/Bow`, `PRIMARY / OPTION 2 / PIVOT FALLBACK / RISK`) |
| `2560×1440` | `Builder` Ultrawide (`demo-builder-2560.png`) | `2560 / 2560` | `scrollH 1440`, `DOM 955`, `selects 0`, `Kẹp Thách Đấu` + `+1 Mốc` visible, `broken 0`, `blurs 0` | **PASS** |
| `1920×1080` | `Builder` FHD | `1920 / 1920` | `scrollH 1080`, Hero HP `34px`, Hero Gold `31.68px`, `broken 0` | **PASS** |
| `1440×900` | `Builder` Desktop (`demo-builder-desktop.png`) | `1440 / 1440` | `scrollH 900`, `DOM 770` (empty) / `955` (populated), `selects 0`, `Đội Hình 13`, `Mở Khóa 1`, `C10`, `broken 0`, `blurs 0` | **PASS** |
| `1280×800` | `Builder` Laptop | `1280 / 1280` | `scrollH 800`, `DOM 955`, `selects 0`, `broken 0`, `blurs 0` | **PASS** |
| `768×1024` | `Builder` Tablet | `768 / 768` | Hero HP `24px`, Hero Gold `22px`, `broken 0` | **PASS** |
| `375×812` | Mobile (`demo-mobile.png`) | `375 / 375` | `DOM 955`, `selects 0`, `broken 0`, `blurs 0` | **PASS** |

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
