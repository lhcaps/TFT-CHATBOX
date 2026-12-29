# ADR-0002: Weak-PC Performance Budget & Zero-Scroll 100dvh HUD

- **Status:** Accepted
- **Date:** 2026-12-30

## Context
Many TFT players run Hexline on laptops or dual-monitor setups alongside the game client, where heavy DOM trees, glassmorphic `backdrop-filter: blur`, large JS bundles, and external drag-and-drop libraries cause frame drops and sluggish interactions.

## Decision
Enforce strict, automatically verified client performance budgets:
1. **0 KB external DnD libraries:** Native HTML5 Drag and Drop paired with 1-click/tap hybrid actions (`hexline/item-move`, `application/x-tft-unit`).
2. **Zero `backdrop-filter: blur`** on Builder and Coach surfaces; solid Obsidian/Slate OKLCH surfaces only.
3. **Pure CSS `clip-path` hex grid** with `React.memo` on `HexCell`, `BenchSlot`, `UnitTile`, and `ItemTile`. Only the active dock tab is mounted in the DOM.
4. **Live DOM ceiling:** `< 1,000` DOM nodes in Basic mode, `index.js < 200 kB` via Vite `manualChunks` (`react-vendor`, `ui-vendor`, `domain-rules`, `codex-app`).
5. **Local HD WebP icons:** 318 icons (`160x160` champions, `96x96` items/featured augments, `64x64` traits) served locally (`1.28 MiB`) to eliminate external CDN flicker and 429 rate limits.
6. **Desktop zero-scroll `100dvh`** at `>= 1024px && >= 700px` with Portal-safe popovers.

## Consequences
- **Positive:** Fast cold load (`index.js` ~140-150 kB raw, ~42-46 kB gzip), instant `<2ms` trait/slam/unlock recomputation, crisp icons across `1280x800` to `2560x1440`.
- **Negative:** Requires disciplined layout sizing and periodic CDP verification across 6 viewports.
