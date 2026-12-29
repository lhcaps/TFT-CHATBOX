# Story 02 — n8n Automation, Docker & Infra Verification

- **Priority:** P0 (Blocker)
- **Estimate:** 3.0h
- **BMAD Role Owner:** Architect + Dev
- **Standards:** Surgical edits only; zero hardcoded secrets; reproducible local setup.

## Problem Statement
1. `apps/backend/Dockerfile` `HEALTHCHECK` hits `http://localhost:8000/health`, which returns 404 because FastAPI mounts `health.router` at `/api/health`.
2. `n8n/workflows/patch_check.json` also hits `http://backend:8000/health` instead of `/api/health`.
3. `n8n/workflows/patch_monitor.json` contains a duplicate `"options"` JSON key (detected by Python `object_pairs_hook`), and compares raw League DDragon version (`16.x.1`) directly to TFT `patch_info.current_patch` (`17.1`) without normalization.
4. `infra/docker-compose.yml` exposes `ports: []` on `backend`, making local health/API checks from host impossible without exec.
5. `infra/.env` is committed to git despite `.gitignore` ignoring `.env`. `infra/.env.example` should be the single canonical template (and duplicated at root `.env.example` or clearly referenced).

## Target Files
- `apps/backend/Dockerfile`
- `infra/docker-compose.yml`
- `infra/.env.example` (align env var names + add clear comments for `API_SECRET_KEY`, `TFT_CACHE_DIR`, `OBSIDIAN_VAULT_PATH`)
- `.env.example` (root pointer / minimal unified template)
- `n8n/workflows/patch_check.json`
- `n8n/workflows/patch_monitor.json`
- `infra/.env` (remove from git tracking via `git rm --cached infra/.env`, keeping local copy if needed only when uncommitted)

## Acceptance Criteria
1. `Dockerfile` `HEALTHCHECK` and `n8n/workflows/patch_check.json` both target `/api/health`.
2. All 4 files in `n8n/workflows/*.json` parse cleanly in Python with **zero duplicate keys**.
3. `patch_monitor.json` normalizes Riot DDragon major.minor patch comparison (`17.1.1` -> `17.1`) and documents credentials clearly (without any hardcoded webhooks or tokens).
4. `infra/docker-compose.yml` maps `8000:8000` for backend (commenting how host Ollama/Supabase connect via `host.docker.internal`).
5. `infra/.env` is untracked from git; `infra/.env.example` matches `apps/backend/app/config.py` field names 1:1.
6. If Docker Desktop daemon is running during execution, run `docker compose -f infra/docker-compose.yml config` (and optional build check); if daemon is stopped, validate YAML/JSON structurally and record the limitation honestly.

## Verification Commands
```powershell
.\.venv\Scripts\python.exe -B -c "
import glob, json
def no_dups(pairs):
    d = {}
    for k, v in pairs:
        if k in d: raise ValueError(f'Duplicate key {k}')
        d[k] = v
    return d
for p in sorted(glob.glob('n8n/workflows/*.json')):
    json.load(open(p, encoding='utf-8'), object_pairs_hook=no_dups)
    print('OK:', p)
"
docker compose -f infra/docker-compose.yml config --quiet; Write-Output "compose exit=$LASTEXITCODE"
git ls-files infra/.env
```
