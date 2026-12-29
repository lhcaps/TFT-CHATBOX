// Deterministic classifier across all 391 Set 19 Augments.
// Extracts tags + interest cap overrides + noInterest + HP gain hints directly from CDragon text.

import type { UiLang } from '../api/types';
import type { Set19AugmentFull, Set19FullData } from '../demo/set19FullLoader';

export type AugmentTag = 'econ' | 'hp' | 'combat' | 'item' | 'trait' | 'hero' | 'prismatic_tour';

export interface ClassifiedAugment {
  id: string;
  tags: AugmentTag[];
  interestCapOverride?: 7 | 10;
  noInterest?: boolean;
  bonusHpHint?: number;
}

export interface AugmentBalanceReport {
  counts: Record<AugmentTag, number>;
  warningVi: string | null;
  warningEn: string | null;
}

const ECON_RE = /\bgold\b|\binterest\b|\breroll|\bxp\b|free shop|shop refresh|level up/i;
const HP_RE = /player health|tactician health|heal\s+\d+\s+tactician|bonus health to your tactician|health each carousel/i;
const ITEM_RE = /\bitem\b|\bcomponent\b|\bartifact\b|\bradiant\b|\banvil\b|\bgloves\b|\bemblem\b/i;
const TRAIT_RE = /\bemblem\b|\bcrown\b|\bcirclet\b|\bprismatic tour\b|\btrait\b|\bunique\b/i;
const COMBAT_RE = /attack damage|ability power|attack speed|armor|magic resist|shield|omnivamp|crit|damage amp|durability|burn|stun|heal/i;

export function classifyAugment(aug: Set19AugmentFull): ClassifiedAugment {
  const text = `${aug.name} ${aug.desc ?? ''}`;
  const low = text.toLowerCase();
  const tags = new Set<AugmentTag>();

  if (aug.isPrismaticTour) tags.add('prismatic_tour');
  if (aug.isHero) tags.add('hero');
  if (ECON_RE.test(text)) tags.add('econ');
  if (HP_RE.test(text)) tags.add('hp');
  if (ITEM_RE.test(text)) tags.add('item');
  if (TRAIT_RE.test(text)) tags.add('trait');
  if (COMBAT_RE.test(text) || tags.size === 0) tags.add('combat');

  let interestCapOverride: 7 | 10 | undefined;
  let noInterest = false;
  if (/no longer gain interest/i.test(text) || aug.id === 'going_long' || aug.id === 'hustler') {
    noInterest = true;
  } else if (aug.id === 'hedge_fund' || /max interest is increased to 10/i.test(text)) {
    interestCapOverride = 10;
  } else if (aug.id === 'investment_strategy_ii' || /max interest is increased by 2/i.test(text)) {
    interestCapOverride = 7;
  }

  let bonusHpHint: number | undefined;
  const hpMatch =
    text.match(/(\d+)\s+(?:player|tactician)\s+health/i) ||
    text.match(/heal\s+(\d+)\s+tactician/i);
  if (hpMatch && !low.includes('per missing player health')) {
    const parsed = parseInt(hpMatch[1], 10);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 100) {
      bonusHpHint = parsed;
    }
  }

  return {
    id: aug.id,
    tags: Array.from(tags),
    ...(interestCapOverride ? { interestCapOverride } : {}),
    ...(noInterest ? { noInterest } : {}),
    ...(bonusHpHint ? { bonusHpHint } : {}),
  };
}

export function buildAugmentClassMap(data: Set19FullData): Map<string, ClassifiedAugment> {
  const map = new Map<string, ClassifiedAugment>();
  for (const a of data.augments) {
    map.set(a.id, classifyAugment(a));
  }
  return map;
}

export function analyzeAugmentBalance(
  selectedAugmentIds: string[],
  augClassMap: Map<string, ClassifiedAugment>,
  isFastCapLine: boolean,
  lang: UiLang,
): AugmentBalanceReport {
  const counts: Record<AugmentTag, number> = {
    econ: 0,
    hp: 0,
    combat: 0,
    item: 0,
    trait: 0,
    hero: 0,
    prismatic_tour: 0,
  };

  for (const id of selectedAugmentIds) {
    const cls = augClassMap.get(id);
    if (!cls) continue;
    for (const tag of cls.tags) counts[tag]++;
  }

  let warningVi: string | null = null;
  let warningEn: string | null = null;

  if (counts.econ >= 2 && counts.combat === 0) {
    warningVi = 'Đã chọn 2+ lõi Kinh tế, ưu tiên lõi Combat ở lượt tới để giữ máu.';
    warningEn = '2+ Econ augments taken; prioritize a Combat augment next to stop bleeding.';
  } else if (selectedAugmentIds.length >= 2 && counts.econ === 0 && isFastCapLine) {
    warningVi = 'Chưa có lõi Kinh tế cho bài Fast 8/9: giữ lợi tức chặt trên 50g.';
    warningEn = '0 Econ augments on a Fast 8/9 line: protect 50g interest strictly.';
  }

  // Keep lang reference clean if caller prefers single field
  if (lang === 'vi' && warningVi) return { counts, warningVi, warningEn };
  return { counts, warningVi, warningEn };
}
