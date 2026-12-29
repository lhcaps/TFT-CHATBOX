# ADR-0003: Pure TypeScript Domain Layer over Rust/WASM

- **Status:** Accepted
- **Date:** 2026-12-30

## Context
Hexline executes real-time TFT rules on every board interaction: trait deduplication, emblem guards, positioning presets, binomial shop roll odds, economy verdicts, 32-unlock progress evaluation, item slam rankings, and fuzzy bilingual search. A Rust/WASM engine was considered for raw compute speed.

## Decision
Keep all 12 tactical engines in **100% pure TypeScript** under `apps/frontend/src/domain/rules/`, enforced by an automated boundary test that forbids imports from React, DOM APIs, network APIs, or outer Clean Architecture layers.

## Consequences
- **Positive:** All computations run over tiny bounded inputs (<= 10 board units, 9 bench slots, 94 champions, 158 items, 391 augments) in under `2ms`. Zero WASM initialization latency, zero toolchain overhead in CI, and instant code-sharing with Node unit tests via `esbuild`.
- **Negative:** If Hexline later adds Monte Carlo combat simulation over tens of thousands of iterations per click, compute-heavy kernels can be extracted behind the same pure domain function signatures into a Web Worker or WASM module.
