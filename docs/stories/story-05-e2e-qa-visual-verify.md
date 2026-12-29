# Story 05 — E2E QA, Responsive Browser Verification & Screenshot Capture

- **Priority:** P1 (Quality Gate & Showcase Proof)
- **Estimate:** 3.5h
- **BMAD Role Owner:** QA
- **Standards:** Real executed checks & visual inspection across PixelPoint breakpoints (no "looks good" guesses).

## Problem Statement
Before publishing for VNG ZingPlay GPOF 2027, we must prove:
1. All backend unit/graph/ranking/SSE tests pass on Python 3.11.
2. Frontend `tsc` + `vite build` pass cleanly.
3. Live rendered UI works smoothly in `DEMO` mode with **zero console errors**, zero horizontal overflow, clean spacing/alignment, crisp states, and responsive drawers across mobile/tablet/desktop breakpoints.
4. High-resolution, lowercase-hyphenated screenshots saved inside `docs/assets/` (per PixelPoint Handoffs Part I) for embedding into `README.md`.

## Target Files / Outputs
- `docs/assets/demo-chat-desktop.png` (`1440×900` — RAG mode with CompCard, inline entity cards & citations)
- `docs/assets/demo-coach-desktop.png` (`1280×800` — Coach mode with Primary Line & Pivot Fallback)
- `docs/assets/demo-empty-desktop.png` (`1440×900` — Starter EmptyState with quick prompts & `DEMO` badge)
- `docs/assets/demo-mobile.png` (`375×812` — Mobile layout + drawer check)
- `docs/QA_VERIFICATION_REPORT.md` (exact test outputs, console error count, breakpoint checklist, known limits)

## Acceptance Criteria
1. Backend `pytest apps/backend/tests -v` passes 100%.
2. Frontend `vite preview` serves production build; browser subagent inspects **all 4 breakpoints** (`375px`, `768px`, `1280px`, `1440px`) confirming:
   - Zero uncaught JS/console errors (in `DEMO` mode, zero failed `/api/*` network errors).
   - Zero horizontal scrollbars (`scrollWidth <= clientWidth`).
   - Interactive flow works: open pre-seeded RAG session -> click citation modal -> switch to Coach session -> send new message & verify progressive streaming -> toggle `LOCAL` mode -> verify graceful offline banner -> switch back to `DEMO` mode.
3. All screenshots captured and named per PixelPoint lowercase-hyphenated rule in `docs/assets/`.
4. `docs/QA_VERIFICATION_REPORT.md` records honest evidence (including what could not be live-tested if Ollama/Docker daemon is absent on host).

## Verification Commands
```powershell
.\.venv\Scripts\python.exe -B -m pytest apps/backend/tests -v
Push-Location apps/frontend; npm exec tsc -- --noEmit; npm run build; Pop-Location
Get-ChildItem docs/assets/*.png | Select-Object Name, Length | Format-Table -AutoSize
```
*(Plus browser subagent live visual check against `http://localhost:4173` during Story 5 execution.)*
