// Real Set 19 pool math & exact Binomial shop hit probability calculator.

import type { UiLang } from '../api/types';
import type { BenchUnit } from './benchEngine';
import type { BuilderIndex, HexUnit } from './boardRules';

// Modern TFT shop odds [1g, 2g, 3g, 4g, 5g] in percentage
export const SHOP_ODDS: Record<number, [number, number, number, number, number]> = {
  3: [75, 25, 0, 0, 0],
  4: [55, 30, 15, 0, 0],
  5: [45, 33, 20, 2, 0],
  6: [30, 40, 25, 5, 0],
  7: [19, 30, 40, 10, 1],
  8: [18, 25, 32, 22, 3],
  9: [15, 20, 25, 30, 10],
  10: [5, 10, 20, 40, 25],
};

// Modern TFT copies per unique champion by cost
export const POOL_BAG_SIZE: Record<number, number> = {
  1: 30,
  2: 25,
  3: 18,
  4: 10,
  5: 9,
};

export interface RollOddsResult {
  unitId: string;
  cost: number;
  isSevenCostUnlock: boolean;
  copiesOwned: number;
  copiesNeeded: number;
  remainingInPool: number;
  totalTierPool: number;
  singleSlotProb: number;
  hitProb: number | null; // 0..1
  expectedGold: number | null;
  noteVi: string;
  noteEn: string;
}

const STAR_COPIES: Record<number, number> = { 1: 1, 2: 3, 3: 9, 4: 27 };

export function countOwnedCopies(unitId: string, units: HexUnit[], bench: Array<BenchUnit | null>): number {
  let total = 0;
  for (const u of units) {
    if (u.unitId === unitId) total += STAR_COPIES[u.star ?? 1] ?? 1;
  }
  for (const b of bench) {
    if (b && b.unitId === unitId) total += STAR_COPIES[b.star ?? 1] ?? 1;
  }
  return total;
}

export function copiesNeededForNextStar(owned: number): number {
  if (owned < 3) return 3 - owned;
  if (owned < 9) return 9 - owned;
  return 0;
}

function logFact(n: number): number {
  let res = 0;
  for (let i = 2; i <= n; i++) res += Math.log(i);
  return res;
}

function binomialPmf(n: number, k: number, p: number): number {
  if (k < 0 || k > n) return 0;
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  const logC = logFact(n) - logFact(k) - logFact(n - k);
  return Math.exp(logC + k * Math.log(p) + (n - k) * Math.log(1 - p));
}

export function binomialAtLeast(n: number, k: number, p: number): number {
  if (k <= 0) return 1;
  if (n <= 0 || p <= 0) return 0;
  if (k > n) return 0;
  if (p >= 1) return 1;
  let less = 0;
  for (let i = 0; i < k; i++) {
    less += binomialPmf(n, i, p);
  }
  return Math.max(0, Math.min(1, 1 - less));
}

export function computeRollOdds(params: {
  unitId: string;
  level: number;
  rollBudget: number;
  units: HexUnit[];
  bench: Array<BenchUnit | null>;
  contestedCopies?: number;
  index: BuilderIndex;
  lang: UiLang;
}): RollOddsResult {
  const { unitId, level, rollBudget, units, bench, contestedCopies = 0, index } = params;
  const unit = index.unitsById.get(unitId);
  if (!unit) {
    return {
      unitId,
      cost: 1,
      isSevenCostUnlock: false,
      copiesOwned: 0,
      copiesNeeded: 0,
      remainingInPool: 0,
      totalTierPool: 0,
      singleSlotProb: 0,
      hitProb: 0,
      expectedGold: null,
      noteVi: 'Không tìm thấy tướng.',
      noteEn: 'Unit not found.',
    };
  }

  // Set 19 7g guard: unlockables do NOT use standard shop odds
  if (unit.cost === 7) {
    const qVi = unit.unlock?.questVi ?? 'Hoàn thành điều kiện Mở Khóa trong trận.';
    const qEn = unit.unlock?.quest ?? 'Complete its in-game Unlock quest.';
    return {
      unitId,
      cost: 7,
      isSevenCostUnlock: true,
      copiesOwned: countOwnedCopies(unitId, units, bench),
      copiesNeeded: 0,
      remainingInPool: 0,
      totalTierPool: 0,
      singleSlotProb: 0,
      hitProb: null,
      expectedGold: null,
      noteVi: `7g Mở Khóa (không tính tỉ lệ shop thường): ${qVi}`,
      noteEn: `7g Unlock (outside normal shop odds): ${qEn}`,
    };
  }

  const clampedLvl = Math.min(10, Math.max(3, level));
  const tierIdx = unit.cost - 1;
  const tierPct = (SHOP_ODDS[clampedLvl]?.[tierIdx] ?? 0) / 100;
  const bagSize = POOL_BAG_SIZE[unit.cost] ?? 10;

  // Dynamic Set 19 unique champion count per cost
  const uniqueInTier = index.data.champions.filter((c) => c.cost === unit.cost).length;
  const copiesOwned = countOwnedCopies(unitId, units, bench);
  const copiesNeeded = copiesNeededForNextStar(copiesOwned);
  const remainingInPool = Math.max(0, bagSize - copiesOwned - contestedCopies);

  // Subtract copies held across all same-cost units on board + bench
  let totalOwnedInTier = contestedCopies;
  for (const c of index.data.champions) {
    if (c.cost === unit.cost) {
      totalOwnedInTier += countOwnedCopies(c.id, units, bench);
    }
  }
  const totalTierPool = Math.max(remainingInPool, uniqueInTier * bagSize - totalOwnedInTier);

  const singleSlotProb = totalTierPool > 0 ? tierPct * (remainingInPool / totalTierPool) : 0;
  const rolls = Math.max(0, Math.floor(rollBudget / 2));
  const slots = rolls * 5;

  const hitProb = copiesNeeded === 0
    ? 1
    : remainingInPool < copiesNeeded
      ? 0
      : binomialAtLeast(slots, copiesNeeded, singleSlotProb);

  // Expected gold to hit copiesNeeded (~2g per 5 slots)
  const expectedGold = copiesNeeded === 0
    ? 0
    : singleSlotProb > 0 && remainingInPool >= copiesNeeded
      ? Math.round((copiesNeeded / (5 * singleSlotProb)) * 2)
      : null;

  const pctStr = hitProb > 0 && hitProb < 0.01 ? '<1%' : `${Math.round(hitProb * 100)}%`;
  return {
    unitId,
    cost: unit.cost,
    isSevenCostUnlock: false,
    copiesOwned,
    copiesNeeded,
    remainingInPool,
    totalTierPool,
    singleSlotProb,
    hitProb,
    expectedGold,
    noteVi: copiesNeeded === 0
      ? `Đã đạt 3★ (${copiesOwned} bản).`
      : `Cần ${copiesNeeded} bản · ${pctStr} trong ${rollBudget}g (${remainingInPool} bản còn trong bể).`,
    noteEn: copiesNeeded === 0
      ? `Already 3★ (${copiesOwned} copies).`
      : `Need ${copiesNeeded} · ${pctStr} in ${rollBudget}g (${remainingInPool} left in pool).`,
  };
}
