# UI_DESIGN_STANDARDS.md — Tactical Companion UI, Motion & Pixel-Perfect Spec

> Distilled Phase 0 frontend standards from all 10 requested design/engineering references (all verified HTTP 200).
> Applies to every file touched under `apps/frontend/`.

---

## 1. Register & Physical Scene (`impeccable.style` + `reference/product.md`)

- **Register**: **Product** (tactical TFT companion tool — design serves fast, low-cognitive-load scanning; familiarity and precision beat novelty).
- **Physical Scene**: *"A TFT player glancing at a second monitor between rounds in a dim room, needing scannable comp, item, trait, and pivot answers in under 3 seconds."*
- **Color Strategy**: **Restrained**
  - Neutral base: cool obsidian/slate OKLCH tinted neutrals (never pure `#000000` or pure `#ffffff`).
  - Surface layering: slightly distinct canvas / sidebar / panel / elevated popover tones using subtle `1px` borders rather than heavy shadows.
  - Primary Accent (≤10% surface): muted **Tactical Amber / Brass** for primary CTAs, active mode indicator, focus rings, and current selection.
  - Semantic Game Tokens (desaturated, readable on dark slate — zero neon glow):
    - Unit Cost tiers: 1-cost slate, 2-cost sage/emerald, 3-cost steel-blue, 4-cost muted plum/orchid (data-semantic only, NOT UI theme chrome!), 5-cost warm brass/gold.
    - Item categories: AD (muted crimson), AP (muted cobalt), Tank (muted emerald), Support (muted teal/slate).
    - Status badges: Live/Healthy (emerald), Demo/Snapshot (amber), Error/Stale (rose/amber).

---

## 2. Anti-AI-Slop Guardrails (`leonxlnx/taste-skill` + `impeccable.style`)

### Hard Ban List (Immediate Reject in QA)
1. **No purple/cyan AI gradients** or cosmic nebula/starfield/glowing orb illustrations (`EmptyState.tsx` constellation blur, `Composer.tsx` purple preset buttons).
2. **No neon/outer glow `box-shadow`s** or pulsing border loops (`ChampionProfile.tsx` infinite 2.5s `boxShadow` glow, `CompCard.tsx` tier `glowShadow`).
3. **No `Inter` font** (`index.css` currently defaults to `Inter`). Use a crisp technical sans + mono pairing (`Plus Jakarta Sans` or `Geist` + `JetBrains Mono` with `font-variant-numeric: tabular-nums` for win rates, avg place, VRAM, match scores, patch numbers). Note: respect zero-Drive-C & offline safety via `@fontsource` or clean local/system-safe fallback stack without broken requests.
4. **No emojis** in UI markup, buttons, labels, alt text, or copy. Use `lucide-react` SVG icons with consistent `strokeWidth={1.75}`.
5. **No `h-screen` bugs** (especially nested `h-screen` in `App.tsx` + `ChatShell.tsx` + `#root`). Use `min-h-[100dvh]` / `h-[100dvh]` once at the shell root and `min-h-0 flex-1` inside flex children.
6. **No nested cards** or card-inside-card boxes everywhere; separate dense meta/citation rows with hairline `border-t`/`divide-y` and negative space.
7. **No `>1px` colored side-stripe borders** (`border-l-4` / `border-r-4`).
8. **No gradient text** (`background-clip: text`).
9. **No decorative glassmorphism** (`backdrop-blur` only where functionally separating overlays like modal backdrop).
10. **No em dashes (`—`) or double hyphens (`--`)** in UI copy. Use colons, periods, commas, or parentheses.
11. **No inline `style={{...}}` sprawl** (`GpuBadge.tsx`, `PatchStatus.tsx`, `CompCard.tsx` must migrate to Tailwind/design tokens).
12. **No fake perfection numbers** in Demo Mode; use grounded values from `tft_set17_patch17_1_data_pack.json` and realistic organic stats.

### Mandatory Interaction States (Every Interactive Component)
- `default`, `hover`, `active`, `focus-visible` (accessible high-contrast ring), `disabled`.
- **Loading**: layout-matched skeleton bars (no centered lonely spinner in message content; subtle inline state on buttons).
- **Empty State**: instructive, scannable tactical starter with 3–4 clickable realistic prompts tailored to the active mode (`Normal`, `RAG`, `Coach`) — zero filler slogans.
- **Error State**: clear inline recovery alert with dismiss + retry / mode switch hint (e.g., if Local Backend is offline, offer 1-click switch to Recruiter Demo Mode).

---

## 3. Motion & Micro-Interaction Craft (`emilkowal.ski`)

Distilled from *7 Practical Animation Tips*, *You Don't Need Animations*, and *Great Animations*:
1. **Purpose over decoration**: Animate only state changes, spatial continuity (drawer slide, modal enter/exit, mode tab indicator), and tactile feedback. **Zero** infinite idle pulsing animations on static icons, stars, or champion cards.
2. **Speed budget**: Routine controls `140ms–220ms`; drawers/modals `200ms–260ms`. Never exceed `300ms`.
3. **Custom `ease-out` curves**: Use `cubic-bezier(0.23, 1, 0.32, 1)` for entrances/state transitions. Avoid weak default `ease`, `linear`, or bouncy/elastic overshoot.
4. **Tactile press**: Apply `active:scale-[0.97]` (`transform`) on clickable buttons, mode tabs, suggestion chips, and quick-prompt tiles.
5. **Never animate from `scale(0)`**: Dialogs/popovers enter from `scale(0.95) translateY(4px)` + `opacity: 0`.
6. **GPU-only properties**: Animate strictly `transform` and `opacity`; never animate `width`, `height`, `top`, `left`, or `box-shadow`.
7. **Reduced motion**: Respect `prefers-reduced-motion: reduce` globally in CSS and wrap motion root with `<MotionConfig reducedMotion="user">`.
8. **Frequency-of-use rule**: High-frequency actions (sending messages, switching sessions) stay crisp and instantaneous; delight belongs in rare transitions only.

---

## 4. Pixel-Perfect Handoffs, Architecture & Feature Flags (`pixelpoint.io`)

### A. Handoffs Guide Parts I–III
- **Asset naming**: lowercase, hyphenated, Latin-only (`docs/assets/demo-chat-desktop.png`, `docs/assets/demo-mobile.png`). Prefer SVG for all icons/marks.
- **Grid & responsive discipline**: CSS Grid for multi-column structures (no brittle flex width math). Verify across `375px` (mobile), `768px` (tablet), `1280px` (laptop), `1440px` (desktop). Prevent horizontal overflow (`overflow-x-hidden`, `min-w-0` on flex children).
- **DRY UI kit**: Single canonical `Button`, `Badge`, `Card`, `Modal`, `Toast`, `Skeleton`, and status indicator styling via `src/index.css` tokens + `src/components/ui/`.
- **Typography & line-height**: Global consistent line-height (`1.45`–`1.55` prose, `1.25`–`1.35` compact headers/badges). Cap chat prose width to `65–72ch`.
- **Element states**: Use standard CSS vocabulary (`default`, `hover`, `active`, `focus-visible`, `disabled`).

### B. UX First (*"Hear me, my young Padawan"*)
- UI serves player workflow and GPOF 2027 clarity:
  - Always visible **Mode Indicator**: `DEMO` (Recruiter Sandbox, zero-setup) vs `LOCAL` (Live Ollama + Supabase + FastAPI + n8n).
  - Clear **Citation Attribution**: progressive reveal (`loading -> preview -> complete`) with click-to-inspect drawer/modal showing source file, heading, and rerank score.
  - Honest **Dataset Snapshot Stamp**: `Set 17 · Patch 17.1` clearly displayed with tooltip explaining snapshot vs automated DDragon refresh.

### C. React Feature Flags (*"How to hide Feature A and show Feature B for different users in React"*)
- Implement lightweight, zero-dependency React Context mirroring the Flagsmith/PixelPoint provider pattern (no external cloud key required):
  - `FeatureFlagProvider` + `useFeatureFlag(flag)` + `<FeatureFlag flag="...">`
  - Resolution precedence: URL query (`?mode=demo` / `?mode=local`) -> `localStorage` override -> `VITE_DEFAULT_MODE` env -> safe default (`demo` if backend health probe fails, or `demo` default for recruiter-friendly zero-setup builds).
  - Flags: `demo_mode`, `local_full_stack`, `show_gpu_telemetry`, `show_patch_status`, `show_architecture_drawer`.
  - Clean separation: demo fixtures & simulated SSE streaming live in `src/demo/` so live backend API code stays untouched and minimal.

### D. Rive App Overview Evaluation (`pixelpoint.io/blog/rive-app-overview/`)
- **Decision: SKIP Rive for this 6-day sprint.**
- Rationale: While Rive offers strong WASM state-machine performance vs Lottie, authoring custom `.riv` assets adds runtime dependency weight and design tooling overhead with zero Product Owner evaluation ROI compared to fixing RAG/Graph stability, shipping Demo Mode, and executing crisp SVG + CSS/Framer Motion sub-220ms transitions. Revisit post-GPOF only if building custom mascot/board visualizers.

---

## 5. Verification Matrix (All 10 Design URLs Verified HTTP 200)

| Source URL | Status | Applied In |
|---|---|---|
| `https://github.com/leonxlnx/taste-skill` | HTTP 200 | Anti-slop rules, font/color/density discipline |
| `https://impeccable.style/` (incl. `#downloads`) | HTTP 200 | Product register, scene sentence, OKLCH, absolute bans |
| `https://emilkowal.ski/` (+ animation essays) | HTTP 200 | `<300ms`, custom `ease-out`, `scale(0.97)`, no `scale(0)` |
| `https://pixelpoint.io/` | HTTP 200 | Craft & engineering baseline |
| `https://pixelpoint.io/blog/handoffs-guide-for-pixel-perfect-design-part-i/` | HTTP 200 | Asset naming, SVG usage, optimization |
| `https://pixelpoint.io/blog/handoffs-guide-for-pixel-perfect-design-part-ii/` | HTTP 200 | Grid systems, breakpoints, responsive height |
| `https://pixelpoint.io/blog/handoffs-guide-for-pixel-perfect-design-part-iii/` | HTTP 200 | DRY UI kit, CSS states, uniform line-height |
| `https://pixelpoint.io/blog/hear-me-my-young-padawan-or-ui-ux-talks/` | HTTP 200 | Research & UX workflow before UI polish |
| `https://pixelpoint.io/blog/how-to-hide-feature-a-and-show-feature-b-for-different-users-in-react/` | HTTP 200 | Feature Flag Provider pattern (Demo vs Local) |
| `https://pixelpoint.io/blog/rive-app-overview/` | HTTP 200 | Evaluated -> explicitly skipped for timeline ROI |
