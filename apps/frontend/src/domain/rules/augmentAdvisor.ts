// Pure-TS 3-Augment Advisor & Spot Scorer (zero React/DOM imports).
// Policy-safe: scores synergy with active board, stage timing, Econ/Combat balance, HP & Encounter
// WITHOUT fabricating Riot Augment winrates.

import type { ActiveTraitStatus, BuilderIndex, HexUnit } from '../entities/builder';
import type { EncounterId } from '../entities/encounter';
import type { AugmentAdvice } from '../entities/match';
import type { Set19AugmentFull } from '../entities/tft';
import type { ClassifiedAugment } from './augmentClassifier';
import { getEncounterMeta } from './encounterEngine';

export interface AugmentSpotContext {
  stage: number; // 2..5
  hp: number;
  gold: number;
  encounterId?: EncounterId;
  golemEmblems?: string[];
  units: HexUnit[];
  activeTraits: ActiveTraitStatus[];
  pickedAugmentIds: string[];
  augClassMap: Map<string, ClassifiedAugment>;
  index: BuilderIndex;
}

function toGrade(score: number): 'S' | 'A' | 'B' | 'C' {
  if (score >= 78) return 'S';
  if (score >= 62) return 'A';
  if (score >= 46) return 'B';
  return 'C';
}

export function scoreAugmentForSpot(aug: Set19AugmentFull, ctx: AugmentSpotContext): AugmentAdvice {
  const cls = ctx.augClassMap.get(aug.id);
  const enc = getEncounterMeta(ctx.encounterId);
  const tags = cls?.tags ?? [];

  let score = aug.tier === 'Prismatic' ? 56 : aug.tier === 'Gold' ? 52 : 46;
  const reasonsVi: string[] = [];
  const reasonsEn: string[] = [];

  const isEcon = tags.includes('econ');
  const isCombat = tags.includes('combat');
  const isItem = tags.includes('item');
  const isHp = tags.includes('hp');

  // Count already-picked econ/combat balance
  let pickedEcon = 0;
  let pickedCombat = 0;
  for (const pid of ctx.pickedAugmentIds) {
    if (!pid || pid === aug.id) continue;
    const pcls = ctx.augClassMap.get(pid);
    if (pcls?.tags.includes('econ')) pickedEcon++;
    if (pcls?.tags.includes('combat')) pickedCombat++;
  }

  // Stage timing
  if (ctx.stage <= 2) {
    if (isEcon && !enc.econAugPenalty) {
      score += 14;
      reasonsVi.push('kinh tế 2-1 mở đường lên 8/9');
      reasonsEn.push('strong 2-1 econ tempo');
    }
    if (isItem) {
      score += 10;
      reasonsVi.push('đồ sớm giữ máu tốt');
      reasonsEn.push('early item power saves HP');
    }
  } else if (ctx.stage === 3) {
    if (isCombat) {
      score += 12;
      reasonsVi.push('bổ sung combat giữa trận');
      reasonsEn.push('midgame combat spike');
    }
  } else {
    if (isCombat) {
      score += 16;
      reasonsVi.push('lõi combat chốt top 4 cuối trận');
      reasonsEn.push('lategame combat power');
    }
    if (isEcon && !isCombat) {
      score -= 18;
      reasonsVi.push('trễ để lấy thêm kinh tế');
      reasonsEn.push('too late for pure econ');
    }
  }

  // Encounter adjustments (e.g., Scuttle Puddle penalizes redundant Econ, boosts Combat/Cap)
  if (isEcon && !isCombat && enc.econAugPenalty > 0) {
    score -= enc.econAugPenalty;
    reasonsVi.push(`${enc.shortVi} giàu sẵn, bớt ưu tiên Econ`);
    reasonsEn.push(`${enc.shortEn} already rich, skip extra econ`);
  }
  if (isCombat && enc.combatAugBoost > 0) {
    score += enc.combatAugBoost;
    reasonsVi.push(`rất hợp ${enc.shortVi}`);
    reasonsEn.push(`strong in ${enc.shortEn}`);
  }
  if (enc.autoAugmentTierByStage?.[Math.min(4, Math.max(2, ctx.stage))] === aug.tier) {
    score += 8;
  }

  // Trainer Golems emblem synergy boost
  if (ctx.golemEmblems && ctx.golemEmblems.length > 0 && cls?.grantsTraitId && ctx.golemEmblems.includes(cls.grantsTraitId)) {
    score += 12;
    const tName = ctx.index.traitsById.get(cls.grantsTraitId)?.viName ?? cls.grantsTraitId;
    reasonsVi.push(`cộng hưởng Ấn Golem ${tName}`);
    reasonsEn.push(`stacks with Golem ${tName} emblem`);
  }

  // 3-augment Econ/Combat balance
  if (isEcon && !isCombat && pickedEcon >= 1) {
    score -= 18;
    reasonsVi.push('đã có lõi Kinh tế, ưu tiên Combat');
    reasonsEn.push('already have Econ, favor Combat');
  }
  if (isCombat && pickedEcon >= 1 && pickedCombat === 0) {
    score += 14;
    reasonsVi.push('cân bằng lại chỉ số giao tranh');
    reasonsEn.push('balances combat stats');
  }

  // Low HP survival guard (<50 HP)
  if (ctx.hp < 50) {
    if (isHp || isCombat || isItem) {
      score += 10;
      reasonsVi.push('cứu máu khẩn khi <50 HP');
      reasonsEn.push('immediate value under 50 HP');
    }
    if (isEcon && !isCombat) {
      score -= 14;
      reasonsVi.push('quá rủi ro dưới 50 HP');
      reasonsEn.push('too greedy under 50 HP');
    }
  }

  // Active trait + Emblem/Crown synergy
  if (cls?.grantsTraitId) {
    const matched = ctx.activeTraits.find((t) => t.trait.id === cls.grantsTraitId);
    if (matched) {
      const closesBp = matched.nextMin !== null && matched.count + 1 === matched.nextMin;
      score += closesBp ? 24 : 14;
      const tName = matched.trait.viName || matched.trait.name;
      reasonsVi.push(closesBp ? `chốt thẳng mốc ${matched.nextMin} ${tName}` : `cộng +1 ${tName}`);
      reasonsEn.push(closesBp ? `hits ${matched.nextMin} ${matched.trait.name} breakpoint` : `+1 ${matched.trait.name}`);
    }
  }

  // Prismatic Tour & Hero augment checks
  if (aug.isPrismaticTour) {
    const bandMatch = ctx.activeTraits.find((t) =>
      aug.name.toLowerCase().includes(t.trait.name.toLowerCase()),
    );
    if (bandMatch && bandMatch.count >= 2) {
      score += 18;
      reasonsVi.push(`khớp khung ${bandMatch.trait.viName}`);
      reasonsEn.push(`matches active ${bandMatch.trait.name}`);
    } else if (ctx.stage <= 2) {
      score += 8;
      reasonsVi.push('mở hướng Prismatic Tour sớm');
      reasonsEn.push('opens early Prismatic Tour line');
    }
  }

  if (aug.isHero) {
    const unitMatch = ctx.units.some((u) => {
      const meta = ctx.index.unitsById.get(u.unitId);
      return meta && aug.desc.toLowerCase().includes(meta.name.toLowerCase());
    });
    if (unitMatch) {
      score += 16;
      reasonsVi.push('khớp tướng đang có trên bàn');
      reasonsEn.push('matches hero unit on board');
    }
  }

  // High-value team-size cap augment
  if (aug.id === 'cursed_crown') {
    if (ctx.hp >= 65) {
      score += 16;
      reasonsVi.push('+2 ô đội hình cực mạnh khi nhiều máu');
      reasonsEn.push('+2 team size shines at high HP');
    } else {
      score -= 12;
      reasonsVi.push('máu thấp rất dễ chết vì sát thương x2');
      reasonsEn.push('risky double damage at low HP');
    }
  }

  const clamped = Math.max(10, Math.min(99, Math.round(score)));
  const rVi = reasonsVi[0] ?? (isCombat ? 'gia tăng sức mạnh giao tranh ổn định' : isItem ? 'bổ sung trang bị linh hoạt' : 'lựa chọn flex theo lobby');
  const rEn = reasonsEn[0] ?? (isCombat ? 'solid combat stat boost' : isItem ? 'flexible item value' : 'situational flex pick');

  return {
    augmentId: aug.id,
    score: clamped,
    grade: toGrade(clamped),
    reasonVi: rVi,
    reasonEn: rEn,
  };
}

export function getTopAugmentRecommendations(
  allAugments: Set19AugmentFull[],
  pickedIds: string[],
  ctx: AugmentSpotContext,
  limit = 6,
): Array<{ augment: Set19AugmentFull; advice: AugmentAdvice }> {
  const pickedSet = new Set(pickedIds.filter(Boolean));
  return allAugments
    .filter((a) => !pickedSet.has(a.id))
    .map((augment) => ({ augment, advice: scoreAugmentForSpot(augment, ctx) }))
    .sort((a, b) => b.advice.score - a.advice.score || a.augment.name.localeCompare(b.augment.name))
    .slice(0, limit);
}

export function rankThreeAugmentChoices(
  choiceIds: string[],
  ctx: AugmentSpotContext,
): Array<{ augment: Set19AugmentFull; advice: AugmentAdvice; rank: number }> {
  const byId = new Map(ctx.index.data.augments.map((a) => [a.id, a]));
  const items = choiceIds
    .map((id) => byId.get(id))
    .filter((a): a is Set19AugmentFull => Boolean(a))
    .map((augment) => ({ augment, advice: scoreAugmentForSpot(augment, ctx) }))
    .sort((a, b) => b.advice.score - a.advice.score);
  return items.map((x, idx) => ({ ...x, rank: idx + 1 }));
}
