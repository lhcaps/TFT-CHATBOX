# Story 03 — Feature-Flagged Recruiter Demo Mode vs. Local Full-Stack Mode

- **Priority:** P0 (High Impact for GPOF 2027)
- **Estimate:** 4.0h
- **BMAD Role Owner:** PM + Dev
- **Design Pattern:** PixelPoint React Feature Flags (*"How to hide Feature A and show Feature B for different users in React"*) adapted as a zero-dependency local React Context Provider (no external SaaS keys needed).

## Problem Statement
Hiring managers at VNG ZingPlay do **not** have Ollama (`qwen3:8b`, `qwen3-embedding:4b`), RTX GPU, or local Supabase running. Today the frontend immediately fails to fetch `/api/sessions` and `/api/chat`, rendering a broken experience.

## Target Files
- `apps/frontend/src/lib/featureFlags.tsx` (new: `FeatureFlagProvider`, `useFeatureFlag`, `<FeatureFlag>`, `useAppMode` supporting `?mode=demo|local`, `localStorage`, and `VITE_DEFAULT_MODE=demo`)
- `apps/frontend/src/demo/demoData.ts` (new: grounded Set 17 Patch 17.1 snapshot sessions, starter prompts, simulated SSE streaming responses with `citation_start -> citation_progress -> token -> citation_end -> done`, inline `ChampionEntity` / `ItemEntity` / `TraitEntity` / `AugmentEntity`, `CompCard`, and `CoachLineOfPlay` examples derived strictly from `tft_set17_patch17_1_data_pack.json`)
- `apps/frontend/src/demo/demoEngine.ts` (new: deterministic query matcher returning realistic progressive SSE events for `normal`, `rag`, and `coach` modes — zero fake `"99.9%"` metrics)
- `apps/frontend/src/hooks/useSession.ts` & `apps/frontend/src/hooks/useStreamingMessages.ts` (fix `citationsRef` reactivity bug so streaming citations actually re-render progressively; route calls cleanly to `demoEngine` when `demo_mode` flag is active)
- `apps/frontend/src/App.tsx` (wrap with `FeatureFlagProvider`, surface clean `DEMO` / `LOCAL` mode toggle + graceful fallback hint when Local backend is unreachable)
- `apps/frontend/vite.config.ts` (ensure `cacheDir` stays inside repo `.cache/vite`)

## Acceptance Criteria
1. Opening the built frontend with **zero backend/Ollama/Supabase** loads immediately into `DEMO` mode with 2 realistic pre-seeded sessions showcasing:
   - A `RAG` conversation with `CompCard`, inline `ChampionEntity` + `ItemEntity`, and expandable progressive `CitationCard`s.
   - A `Coach` conversation with `CoachLineOfPlay` (Primary Line, Pivot Fallback, Risk Assessment).
2. Asking new questions in `DEMO` mode streams tokens progressively (~15–25ms/chunk feels snappy, respects cancel/abort), reveals citations (`loading -> preview -> complete`), and persists new demo sessions in `localStorage`.
3. Switching `?mode=local` or clicking the header `DEMO / LOCAL` toggle routes requests to real `/api/*` FastAPI endpoints. When Local backend is offline, displays a crisp inline banner with a 1-click "Switch to Demo Mode" action.
4. No external cloud API calls or Flagsmith account keys required.
5. `tsc --noEmit` and `vite build` pass cleanly with zero warnings/errors.

## Verification Commands
```powershell
$env:NPM_CONFIG_CACHE = "D:\Study\Project\TFT-Chatbox\.cache\npm"
$env:TEMP = "D:\Study\Project\TFT-Chatbox\.tmp"; $env:TMP = $env:TEMP
Push-Location apps/frontend
npm exec tsc -- --noEmit; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Pop-Location
Remove-Item -Recurse -Force .tmp -ErrorAction SilentlyContinue
```
