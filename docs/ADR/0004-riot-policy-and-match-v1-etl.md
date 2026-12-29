# ADR-0004: Riot TFT Policy Compliance & Match-V1 ETL Architecture

- **Status:** Accepted
- **Date:** 2026-12-30

## Context
Riot Games strictly restricts third-party TFT tools from acting as live in-game overlays, automating inputs, reading screens automatically, or revealing hidden opponent information. Additionally, Development API keys have tight rate limits and must never be exposed in client bundles or git history.

## Decision
1. **Strictly out-of-game companion:** Hexline operates as a pre-game/between-game planner, manual self-play journal, and post-game/VOD review assistant. Screenshot uploads are explicitly user-initiated manual reviews; DEMO mode never simulates fake image recognition.
2. **Tactical options over dictates:** Coach recommendations present 2-3 options with trade-offs rather than commanding a single scripted move.
3. **Anonymized Match-V1 ETL (`riot_match_pipeline.py`):** Pulls `VN2` Challenger ranked Set 19 matches server-side/offline, strips all PUUIDs and API keys, deduplicates `match_id`, honors `Retry-After` on HTTP 429, strips Solo Artist 1-unit traits from `comp_key`, and outputs static aggregate JSON (`vn2_challenger_snapshot.json`) with `min_sample >= 3`.
4. **Honest attribution:** UI labels real sample sizes (`VN2 Cao Thu · n=X`) and never fabricates missing stats or winrates.

## Consequences
- **Positive:** Safe compliance with Riot TFT policy, zero secrets in git/frontend, real grounded Challenger item and comp reference data even in zero-setup DEMO mode.
- **Negative:** Development-key snapshots reflect a bounded recent window (currently 40 matches / 320 boards) until upgraded to a Production API key with scheduled refresh.
