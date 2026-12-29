// Audited modern TFT Economy, Streak (Set 10+), Win +1g Before Interest, Non-PvP Rounds,
// Player Damage, Lives Left & XP Curve engine (zero React/DOM imports).

import type { EncounterId } from '../entities/encounter';
import type { UiLang } from '../entities/tft';
import type { BenchUnit, BuilderSnapshot, HexUnit } from '../entities/builder';
import type { EconReport, EconVerdictCode, MatchState, RoundEntry } from '../entities/match';
import type { ClassifiedAugment } from './augmentClassifier';
import { getEncounterMeta } from './encounterEngine';

export type { EconReport, EconVerdictCode, MatchState, RoundEntry };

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

export interface CleanMatchBundle {
  builder: BuilderSnapshot;
  match: MatchState;
  activeEnemyThreats: string[];
  contestedCount: number;
}

export function createInitialMatchState(encounterId: EncounterId = 'standard'): MatchState {
  return {
    stage: 2,
    round: 1,
    hp: 100,
    gold: 0,
    xp: 0,
    streak: 0,
    encounterId,
    history: [],
  };
}

export function createCleanMatchState(): CleanMatchBundle {
  return {
    builder: {
      stage: 'stage2',
      level: 3,
      units: [],
      bench: Array.from({ length: 9 }, () => null),
      heldComponents: [],
      completedItemBag: [],
      augments: [],
      unlockedUnitIds: [],
      encounterId: 'standard',
      golemEmblems: [],
      manualExtraSlots: 0,
    },
    match: createInitialMatchState('standard'),
    activeEnemyThreats: [],
    contestedCount: 0,
  };
}

export function calcMaxHp(
  selectedAugmentIds: string[],
  augClassMap: Map<string, ClassifiedAugment>,
): number {
  for (const id of selectedAugmentIds) {
    if (augClassMap.get(id)?.bonusHpHint) return 150;
  }
  return 100;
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

// Exact modern TFT rule: winning combat grants +1g IMMEDIATELY BEFORE interest lock!
export function calcNextRoundIncome(
  gold: number,
  streak: number,
  maxInterest: number,
  won = false,
): number {
  const winGold = won ? 1 : 0;
  const interestBase = gold + winGold;
  return 5 + calcInterest(interestBase, maxInterest) + calcStreakGold(streak) + winGold;
}

export function calcLossDamage(stage: number, survivingUnits: number): number {
  const base = STAGE_BASE_DAMAGE[Math.min(7, Math.max(2, stage))] ?? 17;
  const clamped = Math.max(0, Math.floor(survivingUnits));
  const unitDmg =
    clamped < UNIT_DAMAGE_TABLE.length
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

function addXpWithAutoLevel(level: number, xp: number, gain: number): { nextLevel: number; nextXp: number } {
  let nextLevel = level;
  let nextXp = xp + gain;
  while (nextLevel < 10 && XP_TO_NEXT[nextLevel] && nextXp >= XP_TO_NEXT[nextLevel]) {
    nextXp -= XP_TO_NEXT[nextLevel];
    nextLevel++;
  }
  return { nextLevel, nextXp };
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
  const nextStreak =
    outcome === 'win'
      ? prevStreak > 0
        ? prevStreak + 1
        : 1
      : prevStreak < 0
        ? prevStreak - 1
        : -1;

  const deltaHp = outcome === 'loss' ? -Math.max(0, lossDamage) : 0;
  const nextHp = Math.max(0, Math.min(150, state.hp + deltaHp));
  // Modern TFT: +1g win bonus hits BEFORE interest snapshot
  const income = calcNextRoundIncome(state.gold, nextStreak, maxInterest, outcome === 'win');
  const nextGold = Math.min(200, state.gold + income);

  const { nextLevel, nextXp } = addXpWithAutoLevel(level, state.xp, 2);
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
      ...state,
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

// Non-PvP rounds (X-4 Carousel & X-7 PvE / Crab) ALWAYS preserve PvP streak & grant no PvP +1g win.
export function applyNonPvpRound(
  state: MatchState,
  phase: 'carousel' | 'pve',
  maxInterest: number,
  level: number,
  encounterId: EncounterId | undefined,
  boardSummary: string,
  snapshotUnits?: HexUnit[],
  snapshotBench?: Array<BenchUnit | null>,
): { nextState: MatchState; nextLevel: number; goldGained: number } {
  const adv = advanceRound(state.stage, state.round);
  const enc = getEncounterMeta(encounterId ?? state.encounterId);
  let goldGained = 0;
  let nextLevel = level;
  let nextXp = state.xp;

  if (phase === 'pve') {
    const interest = calcInterest(state.gold, maxInterest);
    const streakGold = calcStreakGold(state.streak);
    const stageStartBonus = adv.round === 1 ? enc.stageStartBonusGold : 0;
    goldGained = 5 + interest + streakGold + enc.pveBonusGold + stageStartBonus;
    const xpRes = addXpWithAutoLevel(level, state.xp, 2);
    nextLevel = xpRes.nextLevel;
    nextXp = xpRes.nextXp;
  }

  const entry: RoundEntry = {
    stage: state.stage,
    round: state.round,
    hp: state.hp,
    gold: state.gold,
    level,
    xp: state.xp,
    streak: state.streak,
    result: phase,
    deltaHp: 0,
    boardSummary,
    snapshotUnits,
    snapshotBench,
  };

  return {
    nextState: {
      ...state,
      stage: adv.stage,
      round: adv.round,
      gold: Math.min(200, state.gold + goldGained),
      xp: nextXp,
      streak: state.streak, // explicitly preserved!
      history: [...state.history.slice(-29), entry],
    },
    nextLevel,
    goldGained,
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
  const avgLossDmg =
    lossEntries.length > 0
      ? Math.max(1, lossEntries.reduce((s, h) => s + Math.abs(h.deltaHp), 0) / lossEntries.length)
      : calcLossDamage(match.stage, 3);
  const livesLeft = match.hp <= 0 ? 0 : Math.ceil(match.hp / avgLossDmg);

  let verdict: EconVerdictCode = 'SAVE';
  let reasonVi = `Giữ lợi tức +${interest}g hướng mốc 50g.`;
  let reasonEn = `Hold +${interest}g interest toward 50g.`;

  if (match.stage >= 4 && match.gold >= 20 && match.hp <= 30) {
    verdict = 'ALL_IN';
    reasonVi = `Còn ${match.hp} HP và ${match.gold}g: ALL-IN ngay, tuyệt đối đừng chết với 20g+ chưa tiêu!`;
    reasonEn = `${match.hp} HP with ${match.gold}g unspent: ALL-IN now before dying rich!`;
  } else if (match.hp <= 22 || livesLeft <= 2) {
    verdict = 'ALL_IN';
    reasonVi = `Còn ~${livesLeft} mạng (${match.hp} HP): roll sạch ổn định bàn ngay.`;
    reasonEn = `~${livesLeft} lives left (${match.hp} HP): all-in now to stabilize.`;
  } else if (match.streak <= -2 && match.stage === 2) {
    verdict = 'SAVE';
    reasonVi = 'Giữ chuỗi thua 5 tới 2-6: cấm roll/lên cấp, chỉ xếp bài hạ 1-2 quân đỡ mất máu.';
    reasonEn = 'Hold 5-losestreak through 2-6: do not roll/level; kill 1-2 units to save HP.';
  } else if (match.streak >= 3 && match.stage <= 3) {
    verdict = level < targetLevel && rollGoldAfterLevel >= 12 ? 'LEVEL' : 'SAVE';
    reasonVi = `Đang chuỗi thắng W${match.streak} (+${streakGold}g): ưu tiên ghép đồ/đẩy cấp bảo vệ chuỗi.`;
    reasonEn = `W${match.streak} streak (+${streakGold}g): slam tempo or level to protect momentum.`;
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
