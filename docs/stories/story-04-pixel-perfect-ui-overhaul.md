# Story 04 — Pixel-Perfect Anti-AI-Slop UI/UX Overhaul

- **Priority:** P0 (Core Evaluation Differentiator)
- **Estimate:** 6.0h
- **BMAD Role Owner:** UX Designer + Dev
- **Standards:** Strictly enforce [`docs/UI_DESIGN_STANDARDS.md`](../UI_DESIGN_STANDARDS.md) (`taste-skill`, `impeccable.style`, `emilkowal.ski`, `pixelpoint.io`).

## Problem Statement
Current frontend exhibits classic AI-generated slop and layout defects:
- Purple/cosmic nebula SVG + pulsing blurs (`EmptyState.tsx`), infinite pulsing `boxShadow` glow (`ChampionProfile.tsx`), tier glow shadows + inline styles (`CompCard.tsx`), purple preset buttons (`Composer.tsx`).
- `Inter` font (`index.css`), pure `#ffffff` / inline style sprawl (`GpuBadge.tsx`, `PatchStatus.tsx`).
- Nested `h-screen` (`App.tsx:82` + `ChatShell.tsx:66` + `#root`).
- Typo `justify-content-between` (`CitationModal.tsx:27`).
- Dead unused file `apps/frontend/src/hooks/useChat.ts`.
- Missing `PRODUCT.md` & `DESIGN.md` context artifacts (per Impeccable skill).

## Target Files
- `PRODUCT.md` (new concise product context at repo root)
- `DESIGN.md` (new concise token/component spec at repo root)
- `apps/frontend/index.html` (clean title, meta description, tactical SVG favicon)
- `apps/frontend/src/index.css` (OKLCH tinted slate/obsidian palette + restrained Tactical Amber/Brass accent, `tabular-nums`, crisp non-Inter sans + `JetBrains Mono` stack, `prefers-reduced-motion`, clean scrollbar, zero pure `#000`/`#fff`)
- `apps/frontend/src/App.tsx` (single `h-[100dvh]` shell, `<MotionConfig reducedMotion="user">`, clean tactical top bar: Brand + Snapshot badge + `DEMO/LOCAL` mode switch + `GpuBadge` + `PatchStatus` + compact Architecture info button)
- `apps/frontend/src/components/ChatShell.tsx` (fix nested `h-screen`, `min-h-0 flex-1`, crisp mobile drawer with `ease-out` slide, clean error recovery strip)
- `apps/frontend/src/components/EmptyState.tsx` (remove cosmic purple glow/stars; build scannable tactical starter with 3–4 clickable realistic prompts adapted to current mode)
- `apps/frontend/src/components/MessageList.tsx` (max prose width `65–72ch`, clear user vs assistant hierarchy, progressive citation drawer/grid without nested card clutter)
- `apps/frontend/src/components/Composer.tsx` (replace purple scenario pills with restrained amber active toggle, crisp `:active scale-[0.97]`, keyboard hint)
- `apps/frontend/src/components/ModeTabs.tsx` (tactile segmented control with clear `Normal` / `RAG` / `Coach` affordance + shared `layoutId` pill at `180ms cubic-bezier(0.23, 1, 0.32, 1)`)
- `apps/frontend/src/components/CompCard.tsx`, `ChampionProfile.tsx`, `ItemCard.tsx`, `AugmentCard.tsx`, `TraitCard.tsx`, `CoachLineOfPlay.tsx` (remove infinite glows & inline styles; muted semantic cost/item colors; `tabular-nums` for rates/avg place; hairline dividers instead of card-in-card)
- `apps/frontend/src/components/CitationCard.tsx`, `CitationModal.tsx`, `SuggestionChips.tsx`, `GpuBadge.tsx`, `PatchStatus.tsx` (fix `justify-between` typo, remove inline styles, `scale(0.95) -> 1` modal enter, skeleton shimmer bars for loading citations, uniform `lucide-react` `strokeWidth={1.75}`, zero emojis & zero em dashes)
- Remove dead unused `apps/frontend/src/hooks/useChat.ts` (confirmed 0 imports across repo)

## Acceptance Criteria
1. **Zero** matches for `purple-`, `h-screen`, `justify-content-between`, `boxShadow` glow animations, or `Inter` in `apps/frontend/src/`.
2. **Zero** emojis and **zero** em dashes (`—`) in UI copy/components.
3. All transitions `<= 260ms`, custom `ease-out` (`cubic-bezier(0.23, 1, 0.32, 1)`), buttons have `active:scale-[0.97]`, modals enter from `scale(0.95)` (never `scale(0)`), `<MotionConfig reducedMotion="user">` enabled.
4. `GpuBadge.tsx`, `PatchStatus.tsx`, and `CompCard.tsx` use design tokens / Tailwind classes (no sprawling inline `style={{...}}`).
5. `PRODUCT.md` and `DESIGN.md` accurately capture the tactical TFT companion register and palette.
6. TypeScript check & Vite production build succeed with zero errors.

## Verification Commands
```powershell
Select-String -Path apps/frontend/src/**/*.tsx, apps/frontend/src/**/*.ts, apps/frontend/src/*.tsx, apps/frontend/src/index.css -Pattern "purple-|h-screen|justify-content-between|'Inter'|repeat:\s*Infinity"
Push-Location apps/frontend
npm exec tsc -- --noEmit; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Pop-Location
```
