// Pure domain entities for match economy, streaks, augments, and shop odds.

import type { BenchUnit, HexUnit } from './builder';
import type { EncounterId } from './encounter';

export interface RoundEntry {
  stage: number;
  round: number;
  hp: number;
  gold: number;
  level: number;
  xp: number;
  streak: number;
  result: 'win' | 'loss' | 'carousel' | 'pve' | 'init';
  deltaHp: number;
  boardSummary: string;
  snapshotUnits?: HexUnit[];
  snapshotBench?: Array<BenchUnit | null>;
}

export interface MatchState {
  stage: number; // 2..7
  round: number; // 1..7
  hp: number;    // 0..150
  gold: number;  // 0..200
  xp: number;
  streak: number; // -10..+10 (negative = loss streak, positive = win streak)
  encounterId?: EncounterId;
  history: RoundEntry[];
}

export type EconVerdictCode = 'SAVE' | 'LEVEL' | 'SLOW_ROLL' | 'ROLL_DOWN' | 'ALL_IN';

export interface EconReport {
  maxInterest: number;
  interest: number;
  streakGold: number;
  nextIncome: number;
  xpToNext: number;
  xpGoldToNext: number;
  xpGoldToTarget: number;
  rollGoldAfterLevel: number;
  avgLossDmg: number;
  livesLeft: number;
  verdict: EconVerdictCode;
  reasonVi: string;
  reasonEn: string;
}

export type AugmentTag = 'econ' | 'hp' | 'combat' | 'item' | 'trait' | 'hero' | 'prismatic_tour';

export interface AugmentStatBonuses {
  scope: 'team' | 'trait';
  traitId?: string;
  hp?: number;
  adPct?: number;
  ap?: number;
  asPct?: number;
  armor?: number;
  mr?: number;
  critPct?: number;
  omnivampPct?: number;
  dmgAmpPct?: number;
}

export interface ClassifiedAugment {
  id: string;
  tags: AugmentTag[];
  interestCapOverride?: 7 | 10;
  noInterest?: boolean;
  bonusHpHint?: number;
  bonusGoldHint?: number;
  bonusXpHint?: number;
  grantsTraitId?: string;
  grantsEmblemId?: string;
  unitStatBonuses?: AugmentStatBonuses;
  isSpecialMechanic: boolean;
}

export interface AugmentBalanceReport {
  counts: Record<AugmentTag, number>;
  warningVi: string | null;
  warningEn: string | null;
}

export interface EffectiveStatBreakdown {
  base: { hp: number | null; ad: number; ap: number; as: number; armor: number; mr: number };
  fromItems: { hp: number; adPct: number; ap: number; asPct: number; armor: number; mr: number };
  fromAugments: { hp: number; adPct: number; ap: number; asPct: number; armor: number; mr: number };
  total: { hp: number | null; ad: number; ap: number; as: number; armor: number; mr: number };
}

export interface AugmentAdvice {
  augmentId: string;
  score: number; // 0..100
  grade: 'S' | 'A' | 'B' | 'C';
  reasonVi: string;
  reasonEn: string;
}

export interface RollOddsResult {
  unitId: string;
  cost: number;
  isSevenCostUnlock: boolean;
  isLocked?: boolean;
  reqLevel?: number | null;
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
