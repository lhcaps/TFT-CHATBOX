# Story 06 — Repo Hygiene, Branch Sync & GPOF 2027 PO-Grade `README.md`

- **Priority:** P1 (Final Showcase Deliverable)
- **Estimate:** 3.5h
- **BMAD Role Owner:** PM + Dev
- **Target Audience:** VNG ZingPlay Game Studios — GPOF 2027 Hiring Panel

## Problem Statement
1. Root `README.md` does not exist.
2. `origin/main` (default GitHub branch) is stuck at Phase 4 (47 commits), hiding 114+ commits of work and leaving `.commit_msg.txt` exposed.
3. Leftover/tracked artifacts (`infra/.env`, `supabase/.temp/`, `supabase/.branches/`, `.cursor/settings.json`) reduce professionalism.
4. Reviewers need a crisp Product-Owner narrative answering: **Problem -> Target Player -> AI + Knowledge Graph + n8n Architecture -> What Was Directly Built -> Measurable Results & Honest Tradeoffs -> Zero-Setup Demo & Local Quick Start**.

## Target Files
- `README.md` (new GPOF 2027 Product-Owner-grade showcase embedding `docs/assets/*.png`, Mermaid architecture diagram, Riot policy compliance callout, verified metrics table citing `smoke_test_results.json` 75/75 PASS & test counts, Demo vs Local setup, honest Set 17 Patch 17.1 snapshot note, and Deferred v2 Roadmap)
- `.gitignore` (add `.venv/`, `.cache/`, `.tmp/`, `_bmad-output/`, `infra/.env`, `supabase/.temp/`, `supabase/.branches/`)
- Untrack clutter safely via `git rm --cached` where appropriate (`infra/.env`, `supabase/.temp/`, `supabase/.branches/`, `.cursor/settings.json` — verify with user before removing anything personal or pushing to GitHub)
- Final git branch prep: prepare clean commit(s) on `master` and provide exact fast-forward/merge command (or execute only with user confirmation) to sync `main` so GitHub landing page displays the complete project.

## Acceptance Criteria
1. `README.md` is crisp, scannable in under 2 minutes, answers all 5 GPOF 2027 rubric pillars with concrete evidence & clickable links to code, SQL migrations, n8n workflows, tests, and screenshots.
2. Zero secrets, tokens, or committed `.env` files remain tracked in git.
3. Clean `git status` and documented 1-command Quick Start for both **Demo Mode** (`npm run build && npm run preview`) and **Local Full-Stack Mode** (`docker compose` + Ollama + Supabase).
4. Explicit honest disclaimer: *Unofficial fan/study companion, no Riot affiliation, zero real-time opponent scouting or in-game overlay (Riot TFT policy compliant).*
5. Clear recommendation/execution to make `main` match `master` on GitHub before submitting the application URL.

## Verification Commands
```powershell
git ls-files infra/.env .commit_msg.txt supabase/.temp supabase/.branches
Select-String -Path README.md -Pattern "docs/assets/|mermaid|GPOF|Riot"
git status -s
git log --oneline -n 10
```
*(No unapproved force-push to GitHub; confirm before running `git push`.)*
