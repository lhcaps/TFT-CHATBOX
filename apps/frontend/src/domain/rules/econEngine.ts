// Audited modern TFT Economy, Streak (Set 10+), Player Damage, Lives Left & XP Curve engine.

import type { UiLang } from '../entities/tft';
import type { BenchUnit } from './benchEngine';
import type { HexUnit } from './boardRules';
import type { ClassifiedAugment } from './augmentClassifier';

export interface RoundEntry {
  stage: number;
  round: number;
  hp: number;
  gold: number;
  level: number;
  xp: number;
  streak: number;
  result: 'win' | 'loss' | 'init';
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

export const STAGE_BASE_DAMAGE: Record<number, number> = {
  2: 0,
  3: 2,
  4: 5,
  5: 8,
  6: 12,
  7: 17,
};

// Modern TFT surviving unit damage lookup (0..8+)
const UNIT_DAMAGE_TABLE = [0, 2, 4, 6, 8, 10, 11, 12, 13];

// Modern TFT XP required from level N -> N+1
export const XP_TO_NEXT: Record<number, number> = {
  2: 2,
  3: 6,
  4: 10,
  5: 20,
  6: 36,
  7: 48,
  8: 76,
  9: 84,
};

export const LOSS_PRESETS = {
  light: 2,  // 1-2 surviving enemies
  medium: 4, // 3-4 surviving enemies
  heavy: 6,  // 5+ surviving enemies
} as const;

export function createInitialMatchState(): MatchState {
  return {
    stage: 2,
    round: 1,
    hp: 100,
    gold: 10,
    xp: 0,
    streak: 0,
    history: [],
  };
}

export function calcMaxInterest(
  selectedAugmentIds: string[],
  augClassMap: Map<string, ClassifiedAugment>,
): number {
  let cap = 5;
  for (const id of selectedAugmentIds) {
    const cls = augClassMap.get(id);
    if (!cls) continue;
    if (cls.noInterest) return 0;
    if (cls.interestCapOverride && cls.interestCapOverride > cap) {
      cap = cls.interestCapOverride;
    }
  }
  return cap;
}

export function calcInterest(gold: number, maxInterest: number): number {
  if (maxInterest <= 0) return 0;
  return Math.min(maxInterest, Math.floor(Math.max(0, gold) / 10));
}

// Set 10+ modern streak bonus: 3-4 -> +1g, 5 -> +2g, 6+ -> +3g
export function calcStreakGold(streak: number): number {
  const abs = Math.abs(streak);
  if (abs >= 6) return 3;
  if (abs === 5) return 2;
  if (abs >= 3) return 1;
  return 0;
}

export function calcNextRoundIncome(
  gold: number,
  streak: number,
  maxInterest: number,
  won = false,
): number {
  return 5 + calcInterest(gold, maxInterest) + calcStreakGold(streak) + (won ? 1 : 0);
}

export function calcLossDamage(stage: number, survivingUnits: number): number {
  const base = STAGE_BASE_DAMAGE[Math.min(7, Math.max(2, stage))] ?? 17;
  const clamped = Math.max(0, Math.floor(survivingUnits));
  const unitDmg = clamped < UNIT_DAMAGE_TABLE.length
    ? UNIT_DAMAGE_TABLE[clamped]
    : UNIT_DAMAGE_TABLE[UNIT_DAMAGE_TABLE.length - 1] + (clamped - (UNIT_DAMAGE_TABLE.length - 1));
  return base + unitDmg;
}

export function calcXpGoldToTargetLevel(level: number, currentXp: number, targetLevel: number): number {
  if (level >= targetLevel) return 0;
  let totalXp = Math.max(0, (XP_TO_NEXT[level] ?? 0) - currentXp);
  for (let lv = level + 1; lv < targetLevel; lv++) {
    totalXp += XP_TO_NEXT[lv] ?? 0;
  }
  return Math.ceil(totalXp / 4) * 4;
}

export function advanceRound(stage: number, round: number): { stage: number; round: number } {
  if (round >= 7) {
    return { stage: Math.min(7, stage + 1), round: stage >= 7 ? 7 : 1 };
  }
  return { stage, round: round + 1 };
}

export function applyRoundOutcome(
  state: MatchState,
  outcome: 'win' | 'loss',
  lossDamage: number,
  maxInterest: number,
  level: number,
  boardSummary: string,
  snapshotUnits?: HexUnit[],
  snapshotBench?: Array<BenchUnit | null>,
): { nextState: MatchState; nextLevel: number } {
  const prevStreak = state.streak;
  const nextStreak = outcome === 'win'
    ? (prevStreak > 0 ? prevStreak + 1 : 1)
    : (prevStreak < 0 ? prevStreak - 1 : -1);

  const deltaHp = outcome === 'loss' ? -Math.max(0, lossDamage) : 0;
  const nextHp = Math.max(0, Math.min(150, state.hp + deltaHp));
  const income = calcNextRoundIncome(state.gold, nextStreak, maxInterest, outcome === 'win');
  const nextGold = Math.min(200, state.gold + income);

  // Passive +2 XP per player combat round
  let nextLevel = level;
  let nextXp = state.xp + 2;
  while (nextLevel < 10 && XP_TO_NEXT[nextLevel] && nextXp >= XP_TO_NEXT[nextLevel]) {
    nextXp -= XP_TO_NEXT[nextLevel];
    nextLevel++;
  }

  const adv = advanceRound(state.stage, state.round);
  const entry: RoundEntry = {
    stage: state.stage,
    round: state.round,
    hp: state.hp,
    gold: state.gold,
    level,
    xp: state.xp,
    streak: state.streak,
    result: outcome,
    deltaHp,
    boardSummary,
    snapshotUnits,
    snapshotBench,
  };

  return {
    nextState: {
      stage: adv.stage,
      round: adv.round,
      hp: nextHp,
      gold: nextGold,
      xp: nextXp,
      streak: nextStreak,
      history: [...state.history.slice(-29), entry],
    },
    nextLevel,
  };
}

export function evaluateEconVerdict(
  match: MatchState,
  level: number,
  maxInterest: number,
  targetLevel: number,
  hasTwoStarCarry: boolean,
  hasPair: boolean,
  isRerollLine: boolean,
  _lang: UiLang,
): EconReport {
  const interest = calcInterest(match.gold, maxInterest);
  const streakGold = calcStreakGold(match.streak);
  const nextIncome = calcNextRoundIncome(match.gold, match.streak, maxInterest, false);
  const xpToNext = Math.max(0, (XP_TO_NEXT[level] ?? 0) - match.xp);
  const xpGoldToNext = level < 10 ? Math.ceil(xpToNext / 4) * 4 : 0;
  const xpGoldToTarget = calcXpGoldToTargetLevel(level, match.xp, targetLevel);
  const rollGoldAfterLevel = match.gold - xpGoldToTarget;

  const lossEntries = match.history.filter((h) => h.result === 'loss' && h.deltaHp < 0);
  const avgLossDmg = lossEntries.length > 0
    ? Math.max(1, lossEntries.reduce((s, h) => s + Math.abs(h.deltaHp), 0) / lossEntries.length)
    : calcLossDamage(match.stage, 3);
  const livesLeft = match.hp <= 0 ? 0 : Math.ceil(match.hp / avgLossDmg);

  let verdict: EconVerdictCode = 'SAVE';
  let reasonVi = `Giữ lợi tức +${interest}g hướng mốc 50g.`;
  let reasonEn = `Hold +${interest}g interest toward 50g.`;

  if (match.hp <= 22 || livesLeft <= 2) {
    verdict = 'ALL_IN';
    reasonVi = `Còn ~${livesLeft} mạng (${match.hp} HP): roll sạch ổn định bàn ngay.`;
    reasonEn = `~${livesLeft} lives left (${match.hp} HP): all-in now to stabilize.`;
  } else if (match.stage >= 4 && !hasTwoStarCarry && match.gold >= 30) {
    verdict = 'ROLL_DOWN';
    reasonVi = `Vòng ${match.stage}-${match.round} chủ lực còn 1★: roll tìm nâng cấp trước khi mất thêm máu.`;
    reasonEn = `Stage ${match.stage}-${match.round} carry still 1★: roll down for upgrades.`;
  } else if (isRerollLine && match.gold >= 50 && level <= 6) {
    verdict = 'SLOW_ROLL';
    reasonVi = `Giữ trên 50g roll nhẹ mỗi vòng${hasPair ? ' (đang có cặp trên bàn)' : ''}.`;
    reasonEn = `Slow roll above 50g${hasPair ? ' (active pair on board)' : ''}.`;
  } else if (level < targetLevel && rollGoldAfterLevel >= 20 && (match.streak >= 3 || match.stage >= 3)) {
    verdict = 'LEVEL';
    reasonVi = `Đủ lên Cấp ${targetLevel} (tốn ${xpGoldToTarget}g, còn dư ${rollGoldAfterLevel}g roll).`;
    reasonEn = `Safe to level to ${targetLevel} (${xpGoldToTarget}g XP, ${rollGoldAfterLevel}g left to roll).`;
  } else if (match.stage === 2 && maxInterest > 0 && match.gold < 30) {
    verdict = 'SAVE';
    reasonVi = `Đầu trận ưu tiên chạm mốc 20-30g, lợi tức hiện tại +${interest}g.`;
    reasonEn = `Stage 2 focus: climb toward 20-30g (currently +${interest}g interest).`;
  }

  return {
    maxInterest,
    interest,
    streakGold,
    nextIncome,
    xpToNext,
    xpGoldToNext,
    xpGoldToTarget,
    rollGoldAfterLevel,
    avgLossDmg: Math.round(avgLossDmg * 10) / 10,
    livesLeft,
    verdict,
    reasonVi,
    reasonEn,
  };
}
