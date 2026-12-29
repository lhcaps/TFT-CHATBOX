# AGENT_STANDARDS.md — Engineering & BMAD Execution Protocol

> Distilled Phase 0 standards for `TFT-CHATBOX` brownfield polish (Target: VNG ZingPlay GPOF 2027, Hard Deadline: `2027-01-04 23:59 UTC+7`).
> All tooling, caches, and docs live strictly inside `D:\Study\Project\TFT-Chatbox`.

---

## 1. BMAD Method — Brownfield Execution Protocol

Runtime initialized locally at `_bmad/` (`bmad` / `bmod-core-tools` / `bmod-method` `6.13.0-next`).

Because this repository already has extensive history (161 commits on `master`, `.planning/` v1.0–v1.4, `deep-research-report.md`, `apps/`, `infra/`, `n8n/`, `supabase/`), we operate strictly in **Brownfield Mode**: leverage existing artifacts and code rather than rewriting greenfield specs.

### Sequential Role Discipline
1. **BMAD Analyst + Architect**:
   - Perform factual codebase audit, git branch inspection (`main` vs `master`), dependency/runtime checks, SQL schema verification, and feasibility/gap matrix.
   - Output: `docs/BMAD_AUDIT_AND_PLAN.md`.
2. **BMAD PM + UX Designer**:
   - Lock scope ruthlessly around GPOF 2027 hiring-panel criteria: **Problem -> Target Player -> AI + Knowledge Graph + n8n Architecture -> Directly Owned Build -> Measurable Results**.
   - Define anti-AI-slop UX/UI spec in `docs/UI_DESIGN_STANDARDS.md` (plus `PRODUCT.md` & `DESIGN.md` during Story 4).
3. **BMAD Scrum Master**:
   - Slice remaining work into small, vertical, independently verifiable stories in `docs/stories/` ordered by impact-to-effort ratio.
4. **BMAD Dev + QA**:
   - Implement story-by-story with tight verification loops and zero regressions. Do not advance past a story until its exact verification commands pass.

### Installed vs. Optional BMAD Skills
- Active locally in `_bmad/` from global install: `bmad` (`core-tools`), `bmad-build` (`method`).
- Role-specific BMAD persona skills (analyst, architect, pm, ux-designer, dev, qa) are listed as optional `absent_skills` in `_bmad/` setup output; their workflows are enacted explicitly via this document and `docs/stories/` without pulling global packages onto Drive C.

---

## 2. Karpathy Engineering Discipline

Sources verified (HTTP 200) and distilled from:
- `https://github.com/multica-ai/andrej-karpathy-skills`
- `https://github.com/forrestchang/andrej-karpathy-skills`
- Local `karpathy-guidelines` skill

### Four Rules (Mandatory on Every Story)
1. **Think Before Coding**:
   - State assumptions explicitly. Verify table names, column types, API endpoints, JSON keys, and dependency versions against actual files before editing.
   - Example caught in Phase 1: inspecting `apps/backend/app/services/retrieval.py` against `supabase/migrations/0001_initial_schema.sql` exposed 5 SQL bugs (`pg_columns`, `document_chunks`, `uuid` vs `int`, scalar `semantic_rank`, ascending cosine distance).
   - If multiple interpretations exist or something is ambiguous, surface the tradeoff instead of guessing silently.
2. **Simplicity First**:
   - Write the minimum code that solves the exact story requirement.
   - Zero speculative abstractions, unused configurability, or single-use wrappers.
   - If 200 lines can be 50 clear lines, simplify.
3. **Surgical Changes**:
   - Do **NOT** rewrite working Phase 1–14 modules.
   - Fix only broken, stale, security-sensitive, or high-impact demo blockers.
   - Match surrounding conventions and formatting.
   - Remove only orphans created by our own changes; mention unrelated dead code explicitly before removing it (e.g., `apps/frontend/src/hooks/useChat.ts` scheduled explicitly in Story 4).
4. **Goal-Driven Execution**:
   - Every story translates requirements into executable checks (pytest, `tsc --noEmit`, `vite build`, JSON/YAML validation, curl/browser checks).
   - "Looks good" is never an acceptable completion criterion.

---

## 3. Ponytail Lazy Senior Dev Discipline

Source verified (HTTP 200) and distilled from:
- `https://github.com/DietrichGebert/ponytail`
- Local `ponytail` skill (level: `full`)

### Decision Ladder (Take the First Option That Fully Works)
1. Does it need to exist? If not requested and not needed for demo reliability/GPOF rubric, skip it and put it in the Cut List.
2. Already in this codebase (helper, component, service, hook, pattern)? Reuse it the way surrounding code does.
3. Standard library or platform feature? Prefer it over custom code.
4. Already installed dependency? Use it. Never add a new package for a few lines of logic.
5. Clear one-liner? Write one line.
6. Otherwise: write the minimum clean code that works.

### Additional Guardrails
- **Never cut**: trust-boundary validation/auth (`Depends(verify_api_key)`), data-loss error handling, security, accessibility, or user-requested deliverables.
- **Bounded shortcuts**: document intentional limits with `shortcut: <the limit>, <when to upgrade>`.
- **Finish the full slice**: a minimal change still updates all broken callers, fixtures, tests, and config it affects.
- **Non-trivial logic leaves a check**: parsers, routers, migrations, or new scripts include a small unit test or assert-based self-check.

---

## 4. Workspace Isolation Policy (Zero Drive C Writes)

- **Strict rule**: Every clone, Python virtualenv (`.venv`), npm/pip cache (`.cache/npm`, `.cache/pip`), TFT data cache (`.cache/tft-copilot`), temp folder (`.tmp`), story file, and build output MUST stay inside `D:\Study\Project\TFT-Chatbox`.
- **Forbidden**: `pip install` into global C: Python, `npm install -g`, `npx` downloading to C: cache, writing artifacts to `C:\Users\ADMIN\.gemini\...`, or relying on `Path.home()` for runtime caches (must fix `tft_cache_dir` in `apps/backend/app/config.py`).
- **PowerShell 5.1 convention**: Never use `&&` or `||`; chain with `;` and check `$LASTEXITCODE`. Always clean up `.tmp` after commands.

---

## 5. Verification Matrix (Gate 0–1 Sources)

| Source | Status | Role |
|---|---|---|
| `https://github.com/DietrichGebert/ponytail` | HTTP 200 | Minimal-change dev discipline |
| `https://github.com/multica-ai/andrej-karpathy-skills` | HTTP 200 | LLM coding guardrails |
| `https://github.com/forrestchang/andrej-karpathy-skills` | HTTP 200 | Redirects/mirrors Karpathy skills |
| Local `bmad` / `bmad-build` (`6.13.0-next`) | Initialized in `_bmad/` | Brownfield orchestration |
