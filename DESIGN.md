# DESIGN.md — Hexline Visual System (Prismatic Tour Backstage)

## Color Strategy: Restrained (OKLCH Obsidian Studio + Stage Amber + 1px Prismatic Hairline)
- **Canvas:** `oklch(0.155 0.008 255)` (cool deep slate, never `#000000`)
- **Sidebar / Chrome:** `oklch(0.18 0.009 255)`
- **Surface / Panel:** `oklch(0.205 0.01 255)`
- **Elevated / Hover:** `oklch(0.24 0.012 255)`
- **Hairline Border:** `oklch(0.285 0.012 255)`
- **Primary Text:** `oklch(0.945 0.006 255)` (never pure `#ffffff`)
- **Secondary Text:** `oklch(0.76 0.01 255)`
- **Muted Text:** `oklch(0.6 0.012 255)`
- **Primary Accent (<=10% surface):** Stage Amber `oklch(0.76 0.145 72)`
- **Prismatic Tour Micro-Accent (STRICTLY 1px hairlines only):** `.prismatic-hairline` — muted OKLCH amber/cyan/orchid/amber linear-gradient used ONLY on the top shell micro-rule and 7-cost `ChampionProfile` card edge (zero glow, zero rainbow fills).

## New Set 19 Data Components
- **`UnitStatsGrid`:** Compact `font-mono tabular-nums` grid displaying official CommunityDragon base stats (`HP`, `AD`, `AS`, `ARM`, `MR`, `MANA`, `RNG`; renders `Untargetable` when Riot encodes `hp: null`, e.g., Sona).
- **`UnlockBadge`:** Subtle `Lock` icon (`lucide-react` `strokeWidth={1.75}`), optional `Req. Lvl X+` pill, and exact unlock quest condition for the 32 locked champions.

## Typography & Motion
- UI & Prose: `"Geist", "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif` (no `Inter`).
- Stats & Metrics: `"JetBrains Mono", ui-monospace, SFMono-Regular, monospace` (`tabular-nums`).
- Motion (`emilkowal.ski`): `140ms–220ms`, `cubic-bezier(0.23, 1, 0.32, 1)`, `active:scale-[0.97]`, zero infinite glows, `<MotionConfig reducedMotion="user">`.
- Viewport: single root `h-[100dvh] flex flex-col overflow-hidden`.
