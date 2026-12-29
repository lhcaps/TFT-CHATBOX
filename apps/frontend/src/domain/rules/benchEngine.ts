// 9-slot TFT Bench engine: sell gold, copy counter, 3-copy auto-merge & sell-for-interest solver.

import type { UiLang } from '../entities/tft';
import { canEquipItem, type BuilderIndex, type HexUnit } from './boardRules';
import type { Set19Playbook } from './set19Playbooks';

export interface BenchUnit {
  unitId: string;
  star: 1 | 2 | 3 | 4;
  itemIds: string[];
}

export interface CopyCountInfo {
  unitId: string;
  totalCopies: number;
  isPair: boolean;
  nearThreeStar: boolean;
  copiesToNext: number;
}

export interface MergeCandidate {
  unitId: string;
  star: 1 | 2 | 3;
  targetStar: 2 | 3 | 4;
  count: number;
}

export interface BenchSellSuggestion {
  sellIndices: number[];
  sellUnits: Array<{ index: number; unitId: string; name: string; gold: number }>;
  totalGold: number;
  newGold: number;
  newInterest: number;
  reasonVi: string;
  reasonEn: string;
}

const CATALYST_IDS = new Set(['malzahar', 'xayah', 'annie', 'ziggs', 'alune', 'yone']);
const STAR_COPIES: Record<number, number> = { 1: 1, 2: 3, 3: 9, 4: 27 };

export function createEmptyBench(): Array<BenchUnit | null> {
  return Array.from({ length: 9 }, () => null);
}

// Official modern TFT sell gold formula
export function sellUnitGold(cost: number, star: number): number {
  const c = Math.max(1, cost);
  if (star <= 1) return c;
  if (star === 2) return c === 1 ? 3 : 3 * c - 1;
  if (star === 3) return c === 1 ? 9 : 9 * c - 1;
  return c === 1 ? 27 : 53;
}

export function aggregateCopyCounts(
  units: HexUnit[],
  bench: Array<BenchUnit | null>,
): Map<string, CopyCountInfo> {
  const totals = new Map<string, number>();
  for (const u of units) {
    totals.set(u.unitId, (totals.get(u.unitId) ?? 0) + (STAR_COPIES[u.star ?? 1] ?? 1));
  }
  for (const b of bench) {
    if (!b) continue;
    totals.set(b.unitId, (totals.get(b.unitId) ?? 0) + (STAR_COPIES[b.star ?? 1] ?? 1));
  }

  const out = new Map<string, CopyCountInfo>();
  for (const [unitId, totalCopies] of totals.entries()) {
    const copiesToNext = totalCopies < 3 ? 3 - totalCopies : totalCopies < 9 ? 9 - totalCopies : 0;
    out.set(unitId, {
      unitId,
      totalCopies,
      isPair: totalCopies === 2,
      nearThreeStar: totalCopies >= 6 && totalCopies < 9,
      copiesToNext,
    });
  }
  return out;
}

export function findMergeCandidates(
  units: HexUnit[],
  bench: Array<BenchUnit | null>,
  index: BuilderIndex,
): MergeCandidate[] {
  const groups = new Map<string, number>();
  for (const u of units) {
    const key = `${u.unitId}:${u.star ?? 1}`;
    groups.set(key, (groups.get(key) ?? 0) + 1);
  }
  for (const b of bench) {
    if (!b) continue;
    const key = `${b.unitId}:${b.star ?? 1}`;
    groups.set(key, (groups.get(key) ?? 0) + 1);
  }

  const out: MergeCandidate[] = [];
  for (const [key, count] of groups.entries()) {
    if (count < 3) continue;
    const [unitId, starStr] = key.split(':');
    const star = Number(starStr) as 1 | 2 | 3 | 4;
    const unit = index.unitsById.get(unitId);
    if (!unit) continue;
    if (star >= 4) continue;
    if (star === 3 && unit.cost > 2) continue;
    out.push({
      unitId,
      star: star as 1 | 2 | 3,
      targetStar: (star + 1) as 2 | 3 | 4,
      count,
    });
  }
  return out;
}

export function mergeThreeCopies(
  units: HexUnit[],
  bench: Array<BenchUnit | null>,
  unitId: string,
  star: 1 | 2 | 3,
  index: BuilderIndex,
): { units: HexUnit[]; bench: Array<BenchUnit | null>; overflowItems: string[] } {
  const unitMeta = index.unitsById.get(unitId);
  if (!unitMeta) return { units, bench, overflowItems: [] };

  const boardIndices = units
    .map((u, idx) => (u.unitId === unitId && (u.star ?? 1) === star ? idx : -1))
    .filter((i) => i >= 0);
  const benchIndices = bench
    .map((b, idx) => (b && b.unitId === unitId && (b.star ?? 1) === star ? idx : -1))
    .filter((i) => i >= 0);

  if (boardIndices.length + benchIndices.length < 3) {
    return { units, bench, overflowItems: [] };
  }

  const nextUnits = units.map((u) => ({ ...u, itemIds: [...u.itemIds] }));
  const nextBench = bench.map((b) => (b ? { ...b, itemIds: [...b.itemIds] } : null));

  // Prefer keeping the first Board instance; fall back to first Bench instance
  const keepOnBoard = boardIndices.length > 0;
  const keepIdx = keepOnBoard ? boardIndices[0] : benchIndices[0];

  const consumedBoard = new Set<number>();
  const consumedBench = new Set<number>();
  const combinedItems: string[] = [];

  let picked = 0;
  const takeFromBoard = (idx: number) => {
    combinedItems.push(...nextUnits[idx].itemIds);
    if (!(keepOnBoard && idx === keepIdx)) consumedBoard.add(idx);
    picked++;
  };
  const takeFromBench = (idx: number) => {
    combinedItems.push(...(nextBench[idx]?.itemIds ?? []));
    if (!(!keepOnBoard && idx === keepIdx)) consumedBench.add(idx);
    picked++;
  };

  for (const idx of boardIndices) {
    if (picked >= 3) break;
    takeFromBoard(idx);
  }
  for (const idx of benchIndices) {
    if (picked >= 3) break;
    takeFromBench(idx);
  }

  // Fit up to 3 valid equipped items onto the upgraded unit; return overflow
  const keptItems: string[] = [];
  const overflowItems: string[] = [];
  for (const iid of combinedItems) {
    const it = index.itemsById.get(iid);
    if (!it) continue;
    const check = canEquipItem(unitMeta, it, keptItems, index);
    if (check.ok) keptItems.push(iid);
    else overflowItems.push(iid);
  }

  const newStar = (star + 1) as 1 | 2 | 3 | 4;
  if (keepOnBoard) {
    nextUnits[keepIdx].star = newStar;
    nextUnits[keepIdx].itemIds = keptItems;
  } else {
    nextBench[keepIdx] = { unitId, star: newStar, itemIds: keptItems };
  }

  const filteredUnits = nextUnits.filter((_, idx) => !consumedBoard.has(idx));
  const finalBench = nextBench.map((b, idx) => (consumedBench.has(idx) ? null : b));

  return { units: filteredUnits, bench: finalBench, overflowItems };
}

export function suggestBenchSellForInterest(
  gold: number,
  maxInterest: number,
  units: HexUnit[],
  bench: Array<BenchUnit | null>,
  topPlaybook: Set19Playbook | null,
  index: BuilderIndex,
  lang: UiLang,
): BenchSellSuggestion | null {
  if (maxInterest <= 0) return null;
  const curInterest = Math.min(maxInterest, Math.floor(Math.max(0, gold) / 10));
  if (curInterest >= maxInterest) return null;

  const need = 10 - (Math.max(0, gold) % 10);
  const copies = aggregateCopyCounts(units, bench);
  const protectedIds = new Set<string>(CATALYST_IDS);
  if (topPlaybook) {
    for (const st of Object.values(topPlaybook.stages)) {
      for (const s of st.units) protectedIds.add(s.unitId);
    }
  }

  // Gather strictly unprotected bench units
  const candidates: Array<{ index: number; unitId: string; name: string; gold: number }> = [];
  for (let i = 0; i < bench.length; i++) {
    const b = bench[i];
    if (!b) continue;
    const copyInfo = copies.get(b.unitId);
    if ((copyInfo?.totalCopies ?? 0) >= 2) continue; // Protect pairs & 3-star chases
    if (protectedIds.has(b.unitId)) continue; // Protect active playbook & catalysts
    if (b.itemIds.length > 0) continue; // Never suggest selling itemized units silently
    const meta = index.unitsById.get(b.unitId);
    if (!meta) continue;
    candidates.push({
      index: i,
      unitId: b.unitId,
      name: lang === 'vi' ? meta.viName : meta.displayName,
      gold: sellUnitGold(meta.cost, b.star),
    });
  }

  if (candidates.length === 0) return null;

  // Pick smallest total sell value covering `need`
  candidates.sort((a, b) => a.gold - b.gold);
  const picked: typeof candidates = [];
  let sum = 0;
  for (const c of candidates) {
    if (sum >= need) break;
    picked.push(c);
    sum += c.gold;
  }
  if (sum < need) return null;

  const newGold = gold + sum;
  const newInterest = Math.min(maxInterest, Math.floor(newGold / 10));
  const names = picked.map((p) => `${p.name} (+${p.gold}g)`).join(', ');
  return {
    sellIndices: picked.map((p) => p.index),
    sellUnits: picked,
    totalGold: sum,
    newGold,
    newInterest,
    reasonVi: `Bán ${names} để chạm mốc ${Math.floor(newGold / 10) * 10}g (+${newInterest}g lợi tức).`,
    reasonEn: `Sell ${names} to hit ${Math.floor(newGold / 10) * 10}g (+${newInterest}g interest).`,
  };
}
