# Meta Research Report: VN2 + KR Challenger (Patch 19.2b)

> **Data Window:** 2026-12-18 to 2026-12-29 (Set 19: Prismatic Tour, Patch 19.2b)
> **Sample:** **280 unique Ranked matches** (`140` `VN2/sea` + `140` `KR/asia`) = **2,240 Challenger boards**
> **Artifact:** [`apps/frontend/public/data/challenger_meta_snapshot.json`](../apps/frontend/public/data/challenger_meta_snapshot.json) (`116.3 KiB`, 100% anonymized, zero PUUIDs / Riot IDs / API keys)

---

## 1. Executive Summary

Using parallel dual-region collection inside [`riot_match_pipeline.py`](../apps/backend/scripts/riot_match_pipeline.py) (`1.28s/req` pacing per routing host, HTTP 429 `Retry-After` backoff, raw match cache deleted immediately after aggregation), Hexline mined **28 canonical comps**, **92 champions with finished-item stats**, **63 champions with 3-item trios**, and **85 champions with Top-4 co-occurrence flex partners**.

These live findings exposed concrete gaps in our initial hand-authored Set 19 playbooks and directly drove **autonomous code & data improvements** across `set19Playbooks.ts`, `tftEncyclopedia.ts`, `itemSlamEngine.ts`, and the backend NetworkX Knowledge Graph (`CO_PLAYED_WITH` edges + `challenger_trios`).

---

## 2. Top Performing Challenger Comps (VN2 + KR)

| Comp Cluster (Canonical Traits :: Carry) | n | Avg Place | Top 4 | Win % | Avg Lvl | Split (KR/VN2) |
|---|---:|---:|---:|---:|---:|:---:|
| `k_da \| renegade \| true_damage :: graves` | 18 | **2.61** | **83.3%** | **27.8%** | 7.8 | 5 / 13 |
| `renegade \| k_da \| true_damage :: graves` | 14 | **2.71** | **85.7%** | 21.4% | 8.1 | 6 / 8 |
| `jazz \| ionic_spark \| arcanist :: smeech` | 16 | **3.00** | **81.2%** | 18.8% | 9.2 | 5 / 11 |
| `bodyguard \| k_da \| classical :: jax` | 18 | **3.33** | **83.3%** | 22.2% | 8.2 | 9 / 9 |
| `jazz \| swiftstriker \| pentakill :: kayle` | 20 | **3.45** | **95.0%** | 0.0% | 9.1 | 9 / 11 |
| `renegade \| k_da \| true_damage :: evelynn` | 21 | **3.48** | **81.0%** | 9.5% | 8.0 | 11 / 10 |
| `trickshot \| illbeats \| k_da :: braum` | 19 | **3.53** | 68.4% | 21.1% | 8.1 | 9 / 10 |
| `trickshot \| k_da \| illbeats :: amumu` | 14 | **3.57** | 57.1% | **28.6%** | 8.0 | 9 / 5 |
| `rock \| arcanist \| frontman :: pyke` | 18 | **3.61** | 61.1% | 22.2% | 8.6 | 6 / 12 |
| `ionic_spark \| bodyguard \| frontman :: gwen` | 19 | **3.63** | 63.2% | 15.8% | 9.0 | 15 / 4 |
| `jazz \| k_da \| bodyguard :: ahri` | 30 | **3.97** | 66.7% | 3.3% | 9.0 | 16 / 14 |

**Crucial Cap Trap Discovered:** Plain `k_da | bodyguard | choreographer :: ahri` (`n=71`, avg `6.15`, `14.1%` Top4) and `ionic_spark | arcanist | encore :: jinx` (`n=29`, avg `5.90`, `17.2%` Top4) bleed heavily at Level 8, whereas splashing **`Jazz`** at Level 9 flips both into Top-4 machines (`ahri` avg `3.97 / 66.7% Top4`; `jinx` avg `3.83 / 65.2% Top4`).

---

## 3. Regional Divergence (VN2 vs KR)

- **VN2-favored:** `Ionic Spark Jinx` (`17 vs 12`), `K/DA Jax` (`28 vs 16` across clusters), `Renegade Graves/Evelynn` (`13 vs 5`), `Jazz Smeech` (`11 vs 5`), `Rock Pyke` (`12 vs 6`).
- **KR-favored:** Level 9 `Gwen Ionic Spark` cap (`15 vs 4`, avg `3.63`), `Beach Pop Pyke` (`11 vs 6`, avg `3.82`), `K/DA Ahri` (`43 vs 28`), `Illbeats Amumu` (`9 vs 5`, avg `3.57`).

---

## 4. Highest-Signal Item Trio Discoveries

| Champion (n) | Mined #1 Winning Trio | n | Avg Place | Top 4 | Old Playbook Difference |
|---|---|---:|---:|---:|---|
| **Jax** (`196`) | `Bloodthirster + Spear of Shojin + Titan's Resolve` | **127** | 3.85 | 66% | Replaced `Jeweled Gauntlet` with `Spear of Shojin` |
| **Alistar** (`136`) | `Protector's Vow x3` | **22** | **3.27** | 68% | Added new playbook around triple Vow Alistar |
| **Evelynn** (`183`) | `Jeweled Gauntlet + Nashor's Tooth + Rabadon's` | 8 | **2.38** | **88%** | Added `Renegade Graves & Evelynn` playbook |
| **Jinx** (`230`) | `Guinsoo's + Infinity Edge + Kraken's Fury` | 24 | 4.46 | 42% | Upgraded over `Last Whisper` (`avg 5.11`) |
| **Aphelios** (`146`) | `Guinsoo's + Infinity Edge + Kraken's Fury` | 20 | 4.35 | **60%** | Upgraded over `Last Whisper` (`avg 4.79, 36%`) |
| **Ahri** (`303`) | `Jeweled Gauntlet + Spear of Shojin + Striker's Flail` | 37 | 4.41 | 51% | Upgraded over `Rabadon's` (`36% Top4`) |
| **Mordekaiser** (`61`) | `Edge of Night + Guinsoo's + Quicksilver` | 7 | 3.71 | 57% | Replaced `BT + JG + Crownguard` |
| **Sona** (`65`) | `Adaptive Helm + Blue Buff + Jeweled Gauntlet` | 5 | **2.20** | **100%** | Confirmed mana-cycle AP build |

---

## 5. Surprising Cross-Trait Flex Co-Occurrences (Top-4 Boards)

| Anchor + Cross-Trait Flex Partner | Co-Rate | Top-4 Count | Avg Place |
|---|---:|---:|---:|
| `kai_sa + braum` | **96.6%** | 84 | **2.31** |
| `evelynn + ekko` | **96.1%** | 124 | **2.40** |
| `seraphine + jax` / `nasus` | **95.2%** | 119 | **2.45** |
| `alistar + swain / galio / locke / pyke` | **95.0%** | 76 | 2.62-2.66 |
| `locke + galio` | **94.3%** | 149 | 2.67 |
| `qiyana + gragas` | **91.7%** | 121 | **2.39** |
| `aphelios + leona` | **90.8%** | 59 | 2.68 |
| `jhin + k_sante` | **89.7%** | 26 | **2.31** |
| `yuumi + galio` | **87.4%** | 153 | **2.50** |

---

## 6. Concrete Self-Improvements Applied to `Hexline`

1. **Added 3 high-performing verified playbooks** to [`set19Playbooks.ts`](../apps/frontend/src/domain/rules/set19Playbooks.ts): `renegade_graves_evelynn` (avg `2.61`), `bodyguard_jax_kda` (avg `3.33`), and `rock_alistar_pyke` (avg `3.61`).
2. **Refined BIS items** across 5 existing playbooks (`ionic_spark_jinx`, `heartsteel_aphelios`, `kda_akali_ahri`, `pentakill_mordekaiser`, `edm_jax_vi`) directly from mined `unit_item_trios`.
3. **Added Chapter 9 (`vn2_kr_challenger_meta`)** to [`tftEncyclopedia.ts`](../apps/frontend/src/domain/rules/tftEncyclopedia.ts) citing exact `n`, `avg_placement`, `top4_rate`, and `VN2 vs KR` divergence.
4. **Enriched Backend NetworkX Knowledge Graph** ([`builder.py`](../apps/backend/app/graph/builder.py)) with weighted `CO_PLAYED_WITH` edges, `challenger_trios`, and `meta_comps`, injected verbatim by [`query_router.py`](../apps/backend/app/application/query_router.py).
5. **Wired directly into `Hexline Builder`:** **`Kẹp Thách Đấu`** flex suggestions in Left Rail, **Top 2 Challenger Item Trios** (1-click equip) in Champion Popover, and Challenger pick-rate tie-breaking in [`itemSlamEngine.ts`](../apps/frontend/src/domain/rules/itemSlamEngine.ts).
