// Deep deterministic classifier & modifier engine across all 391 Set 19 Augments.
// Parses ONLY explicit static numbers from CDragon text; ambiguous/conditional augments
// are honestly marked isSpecialMechanic = true.

import type { UiLang } from '../api/types';
import type { Set19AugmentFull, Set19ChampionFull, Set19FullData } from '../demo/set19FullLoader';
import type { BuilderIndex } from './boardRules';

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

const ECON_RE = /\bgold\b|\binterest\b|\breroll|\bxp\b|free shop|shop refresh|level up/i;
const HP_RE = /player health|tactician health|heal\s+\d+\s+tactician|bonus health to your tactician|health each carousel/i;
const ITEM_RE = /\bitem\b|\bcomponent\b|\bartifact\b|\bradiant\b|\banvil\b|\bgloves\b|\bemblem\b/i;
const TRAIT_RE = /\bemblem\b|\bcrown\b|\bcirclet\b|\bcrest\b|\bprismatic tour\b|\btrait\b|\bunique\b/i;
const COMBAT_RE = /attack damage|ability power|attack speed|armor|magic resist|shield|omnivamp|crit|damage amp|durability|burn|stun|heal/i;

function parseStaticTeamStats(text: string): AugmentStatBonuses | undefined {
  // Only match unambiguous immediate team-wide stat lines ("Your team gains ..." / "Your champions gain ...")
  if (!/(?:your team gains|your champions gain)/i.test(text)) return undefined;
  // Skip conditional delayed / stacking clauses when extracting flat baseline bonuses
  const conditionalRe = /after \d+ seconds|for each|every \d+ seconds|when |if you have/i;
  const sentences = text.split(/(?<=[.!?])\s+/);
  const targetSentence = sentences.find(
    (s) => /(?:your team gains|your champions gain)/i.test(s) && !conditionalRe.test(s),
  );
  if (!targetSentence) return undefined;

  const bonus: AugmentStatBonuses = { scope: 'team' };
  const hpM = targetSentence.match(/\b(\d+)\s+(?:bonus\s+)?health\b/i);
  const adM = targetSentence.match(/\b(\d+)%\s+(?:bonus\s+)?attack damage\b/i);
  const apM = targetSentence.match(/\b(\d+)(%?)\s+(?:bonus\s+)?ability power\b/i);
  const asM = targetSentence.match(/\b(\d+)%\s+(?:bonus\s+)?attack speed\b/i);
  const armM = targetSentence.match(/\b(\d+)\s+armor(?:\s+and\s+magic resist)?\b/i);
  const mrM = targetSentence.match(/\b(\d+)\s+magic resist\b/i);
  const critM = targetSentence.match(/\b(\d+)%\s+critical strike chance\b/i);
  const omniM = targetSentence.match(/\b(\d+)%\s+omnivamp\b/i);
  const daM = targetSentence.match(/\b(\d+)%\s+damage amp\b/i);

  if (hpM) bonus.hp = parseInt(hpM[1], 10);
  if (adM) bonus.adPct = parseInt(adM[1], 10);
  if (apM) bonus.ap = parseInt(apM[1], 10);
  if (asM) bonus.asPct = parseInt(asM[1], 10);
  if (armM) bonus.armor = parseInt(armM[1], 10);
  if (mrM) bonus.mr = parseInt(mrM[1], 10);
  else if (armM && /armor\s+and\s+magic resist/i.test(targetSentence)) bonus.mr = parseInt(armM[1], 10);
  if (critM) bonus.critPct = parseInt(critM[1], 10);
  if (omniM) bonus.omnivampPct = parseInt(omniM[1], 10);
  if (daM) bonus.dmgAmpPct = parseInt(daM[1], 10);

  const hasAny =
    bonus.hp || bonus.adPct || bonus.ap || bonus.asPct ||
    bonus.armor || bonus.mr || bonus.critPct || bonus.omnivampPct || bonus.dmgAmpPct;
  return hasAny ? bonus : undefined;
}

export function classifyAugment(
  aug: Set19AugmentFull,
  traitNameToId?: Map<string, string>,
  emblemByTraitId?: Map<string, string>,
): ClassifiedAugment {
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

  let bonusGoldHint: number | undefined;
  const goldMatch = (aug.desc ?? '').match(/\bgain\s+(\d+)\s+gold\b/i);
  if (goldMatch) {
    const parsed = parseInt(goldMatch[1], 10);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 100) {
      bonusGoldHint = parsed;
    }
  }

  let bonusXpHint: number | undefined;
  const xpMatch = (aug.desc ?? '').match(/\bgain\s+(\d+)\s+xp\b/i);
  if (xpMatch) {
    const parsed = parseInt(xpMatch[1], 10);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 100) {
      bonusXpHint = parsed;
    }
  }

  // Match Emblem/Crown/Circlet/Crest augments safely against Set 19 traits
  let grantsTraitId: string | undefined;
  let grantsEmblemId: string | undefined;
  if (traitNameToId) {
    const embMatch = (aug.desc ?? '').match(/gain\s+(?:a|an)\s+([A-Za-z0-9/'\-\s]+?)\s+emblem\b/i);
    if (embMatch) {
      const candidateName = embMatch[1].trim().toLowerCase();
      const tid = traitNameToId.get(candidateName);
      if (tid) {
        grantsTraitId = tid;
        grantsEmblemId = emblemByTraitId?.get(tid);
      }
    }
  }

  const unitStatBonuses = parseStaticTeamStats(aug.desc ?? '');

  const hasDeterministicEffect = Boolean(
    interestCapOverride || noInterest || bonusHpHint || bonusGoldHint || bonusXpHint || grantsTraitId || unitStatBonuses,
  );

  return {
    id: aug.id,
    tags: Array.from(tags),
    ...(interestCapOverride ? { interestCapOverride } : {}),
    ...(noInterest ? { noInterest } : {}),
    ...(bonusHpHint ? { bonusHpHint } : {}),
    ...(bonusGoldHint ? { bonusGoldHint } : {}),
    ...(bonusXpHint ? { bonusXpHint } : {}),
    ...(grantsTraitId ? { grantsTraitId } : {}),
    ...(grantsEmblemId ? { grantsEmblemId } : {}),
    ...(unitStatBonuses ? { unitStatBonuses } : {}),
    isSpecialMechanic: !hasDeterministicEffect,
  };
}

export function buildAugmentClassMap(data: Set19FullData): Map<string, ClassifiedAugment> {
  const traitNameToId = new Map<string, string>();
  for (const t of data.traits) {
    traitNameToId.set(t.name.toLowerCase(), t.id);
    traitNameToId.set(t.viName.toLowerCase(), t.id);
  }
  const emblemByTraitId = new Map<string, string>();
  for (const it of data.items) {
    if (it.tier === 'emblem' && it.grantsTraitId) {
      emblemByTraitId.set(it.grantsTraitId, it.id);
    }
  }

  const map = new Map<string, ClassifiedAugment>();
  for (const a of data.augments) {
    map.set(a.id, classifyAugment(a, traitNameToId, emblemByTraitId));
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

  if (lang === 'vi' && warningVi) return { counts, warningVi, warningEn };
  return { counts, warningVi, warningEn };
}

const STAR_MULT_HP: Record<number, number> = { 1: 1, 2: 1.8, 3: 3.24, 4: 5.83 };
const STAR_MULT_AD: Record<number, number> = { 1: 1, 2: 1.5, 3: 2.25, 4: 3.38 };

export function computeUnitEffectiveStats(
  unit: Set19ChampionFull,
  star: number,
  itemIds: string[],
  augmentIds: string[],
  index: BuilderIndex,
  augClassMap: Map<string, ClassifiedAugment>,
): EffectiveStatBreakdown {
  const hpMult = STAR_MULT_HP[star] ?? 1;
  const adMult = STAR_MULT_AD[star] ?? 1;
  const baseHp = unit.stats.hp == null ? null : Math.round(unit.stats.hp * hpMult);
  const baseAd = Math.round(Number(unit.stats.ad ?? 0) * adMult);
  const baseAp = 100;
  const baseAs = Number(unit.stats.as ?? 0.7);
  const baseArmor = Number(unit.stats.armor ?? 0);
  const baseMr = Number(unit.stats.mr ?? 0);

  const fromItems = { hp: 0, adPct: 0, ap: 0, asPct: 0, armor: 0, mr: 0 };
  for (const iid of itemIds) {
    const it = index.itemsById.get(iid);
    if (!it) continue;
    const ef = it.effects || {};
    fromItems.hp += Number(ef.Health ?? ef.BonusHealth ?? ef.EmblemHealth ?? 0);
    const adVal = Number(ef.AD ?? ef.AttackDamage ?? ef.EmblemAD ?? 0);
    fromItems.adPct += Math.abs(adVal) <= 2.5 ? adVal * 100 : adVal;
    const apVal = Number(ef.AP ?? ef.AbilityPower ?? ef.EmblemAP ?? 0);
    fromItems.ap += apVal;
    const asVal = Number(ef.AS ?? ef.AttackSpeed ?? ef.EmblemAS ?? 0);
    fromItems.asPct += Math.abs(asVal) <= 2.5 ? asVal * 100 : asVal;
    fromItems.armor += Number(ef.Armor ?? ef.EmblemArmor ?? 0);
    fromItems.mr += Number(ef.MagicResist ?? ef.MR ?? ef.EmblemMR ?? 0);
  }

  const fromAugments = { hp: 0, adPct: 0, ap: 0, asPct: 0, armor: 0, mr: 0 };
  for (const aid of augmentIds) {
    const b = augClassMap.get(aid)?.unitStatBonuses;
    if (!b || b.scope !== 'team') continue;
    fromAugments.hp += b.hp ?? 0;
    fromAugments.adPct += b.adPct ?? 0;
    fromAugments.ap += b.ap ?? 0;
    fromAugments.asPct += b.asPct ?? 0;
    fromAugments.armor += b.armor ?? 0;
    fromAugments.mr += b.mr ?? 0;
  }

  const totalHp = baseHp === null ? null : Math.round(baseHp + fromItems.hp + fromAugments.hp);
  const totalAd = Math.round(baseAd * (1 + (fromItems.adPct + fromAugments.adPct) / 100));
  const totalAp = Math.round(baseAp + fromItems.ap + fromAugments.ap);
  const totalAs = Math.round(baseAs * (1 + (fromItems.asPct + fromAugments.asPct) / 100) * 100) / 100;
  const totalArmor = Math.round(baseArmor + fromItems.armor + fromAugments.armor);
  const totalMr = Math.round(baseMr + fromItems.mr + fromAugments.mr);

  return {
    base: { hp: baseHp, ad: baseAd, ap: baseAp, as: baseAs, armor: baseArmor, mr: baseMr },
    fromItems: {
      hp: Math.round(fromItems.hp),
      adPct: Math.round(fromItems.adPct),
      ap: Math.round(fromItems.ap),
      asPct: Math.round(fromItems.asPct),
      armor: Math.round(fromItems.armor),
      mr: Math.round(fromItems.mr),
    },
    fromAugments,
    total: { hp: totalHp, ad: totalAd, ap: totalAp, as: totalAs, armor: totalArmor, mr: totalMr },
  };
}
