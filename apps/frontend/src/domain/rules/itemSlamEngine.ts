// Optimal Item Slam + Leftover Component -> Carousel Priority Engine.

import type { ChallengerMetaSnapshot, Set19ItemFull, UiLang } from '../entities/tft';
import type { EncounterId } from '../entities/encounter';
import {
  makePairKey,
  type ActiveTraitStatus,
  type BoardUtilityReport,
  type BuilderIndex,
  type HexUnit,
  type StageKey,
} from './boardRules';
import { getEncounterMeta } from './encounterEngine';
import { getRecommendedItemsForUnit, type Set19Playbook } from './set19Playbooks';

export interface SlamRecommendation {
  item: Set19ItemFull;
  recipeIds: [string, string];
  targetUnitId: string | null;
  targetUnitName: string | null;
  leftoverIds: string[];
  carouselTarget: {
    componentId: string;
    componentName: string;
    componentIcon: string;
    resultItem: Set19ItemFull;
  } | null;
  reasonVi: string;
  reasonEn: string;
  score: number;
}

export interface SlamReport {
  slams: SlamRecommendation[];
  holdAdviceVi: string | null;
  holdAdviceEn: string | null;
}

// High-flex early-to-late tempo slams verified against Set 19 combined IDs
const HIGH_FLEX_SLAMS = new Set([
  'sunfire_cape',
  'warmog_s_armor',
  'protector_s_vow',
  'adaptive_helm',
  'void_staff',
  'guinsoo_s_rageblade',
  'bloodthirster',
  'steadfast_heart',
  'evenshroud',
  'spear_of_shojin',
  'ionic_spark',
  'last_whisper',
]);

const UTILITY_ITEM_TAGS: Record<string, Array<'sunder' | 'shred' | 'wound'>> = {
  last_whisper: ['sunder'],
  evenshroud: ['sunder', 'shred'],
  void_staff: ['shred'],
  ionic_spark: ['shred'],
  sunfire_cape: ['wound'],
  morellonomicon: ['wound'],
  red_buff: ['wound'],
};

function findBestHolder(
  item: Set19ItemFull,
  units: HexUnit[],
  index: BuilderIndex,
  lang: UiLang,
): { unitId: string | null; unitName: string | null } {
  if (units.length === 0) return { unitId: null, unitName: null };
  let best: { unitId: string; name: string; score: number } | null = null;
  for (const hex of units) {
    if (hex.itemIds.length >= 3) continue;
    const u = index.unitsById.get(hex.unitId);
    if (!u) continue;
    let s = u.cost * 3;
    const recs = getRecommendedItemsForUnit(u);
    if (recs.includes(item.id)) s += 25;
    if (item.category === 'Tank' && u.cardRole === 'tank') s += 20;
    if (item.category === 'AD' && u.role.toLowerCase().startsWith('ad')) s += 16;
    if (item.category === 'AP' && u.role.toLowerCase().startsWith('ap')) s += 16;
    if (!best || s > best.score) {
      best = { unitId: u.id, name: lang === 'vi' ? u.viName : u.displayName, score: s };
    }
  }
  return best ? { unitId: best.unitId, unitName: best.name } : { unitId: null, unitName: null };
}

function pickCarouselTarget(
  leftoverIds: string[],
  craftedItemId: string,
  desiredItems: Set<string>,
  index: BuilderIndex,
  lang: UiLang,
): SlamRecommendation['carouselTarget'] {
  if (leftoverIds.length === 0) return null;
  const leftover = leftoverIds[0];
  let best: { comp: Set19ItemFull; result: Set19ItemFull; score: number } | null = null;

  for (const comp of index.components) {
    if (comp.id === 'spatula' || comp.id === 'frying_pan') continue;
    const result = index.componentPairMap.get(makePairKey(leftover, comp.id));
    if (!result || result.id === craftedItemId) continue;
    let score = 0;
    if (desiredItems.has(result.id)) score += 30;
    if (HIGH_FLEX_SLAMS.has(result.id)) score += 16;
    if (UTILITY_ITEM_TAGS[result.id]) score += 10;
    if (!best || score > best.score) {
      best = { comp, result, score };
    }
  }
  if (!best) return null;
  return {
    componentId: best.comp.id,
    componentName: lang === 'vi' ? best.comp.viName : best.comp.name,
    componentIcon: best.comp.icon,
    resultItem: best.result,
  };
}

export function recommendSlams(
  heldComponentIds: string[],
  units: HexUnit[],
  topPlaybook: Set19Playbook | null,
  utility: BoardUtilityReport,
  stage: StageKey,
  index: BuilderIndex,
  lang: UiLang,
  metaSnapshot?: ChallengerMetaSnapshot | null,
): SlamReport {
  const hasEmblemPiece = heldComponentIds.includes('spatula') || heldComponentIds.includes('frying_pan');
  const craftableComps = heldComponentIds.filter((id) => id !== 'spatula' && id !== 'frying_pan');

  if (craftableComps.length < 2) {
    return {
      slams: [],
      holdAdviceVi: hasEmblemPiece
        ? 'Giữ Xẻng/Chảo chờ ấn tộc chủ lực; đừng ghép bừa.'
        : 'Thêm ít nhất 2 mảnh đồ để gợi ý ghép tối ưu.',
      holdAdviceEn: hasEmblemPiece
        ? 'Hold Spatula/Pan for a core trait emblem instead of forcing.'
        : 'Add at least 2 components for slam & carousel lines.',
    };
  }

  const desiredItems = new Set<string>(topPlaybook?.coreItemIds ?? []);
  for (const hex of units) {
    const u = index.unitsById.get(hex.unitId);
    if (u) {
      for (const rec of getRecommendedItemsForUnit(u)) desiredItems.add(rec);
    }
  }

  const seenPairs = new Set<string>();
  const scored: SlamRecommendation[] = [];

  for (let i = 0; i < craftableComps.length; i++) {
    for (let j = i + 1; j < craftableComps.length; j++) {
      const a = craftableComps[i];
      const b = craftableComps[j];
      const pairKey = makePairKey(a, b);
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const item = index.componentPairMap.get(pairKey);
      if (!item) continue;

      let score = 0;
      const reasonsVi: string[] = [];
      const reasonsEn: string[] = [];

      if (desiredItems.has(item.id)) {
        score += 32;
        reasonsVi.push('khớp BIS bài hiện tại');
        reasonsEn.push('fits board/playbook BIS');
      }
      if (HIGH_FLEX_SLAMS.has(item.id)) {
        score += 20;
        reasonsVi.push('flex giữ máu tốt');
        reasonsEn.push('strong flex tempo slam');
      }

      const tags = UTILITY_ITEM_TAGS[item.id] ?? [];
      const plugsMissing: string[] = [];
      if (tags.includes('sunder') && !utility.sunder.active) {
        score += 18;
        plugsMissing.push(lang === 'vi' ? 'Giảm Giáp' : 'Sunder');
      }
      if (tags.includes('shred') && !utility.shred.active) {
        score += 18;
        plugsMissing.push(lang === 'vi' ? 'Giảm Kháng' : 'Shred');
      }
      if (tags.includes('wound') && !utility.wound.active) {
        score += 16;
        plugsMissing.push(lang === 'vi' ? 'Vết Thương Sâu' : 'Wound');
      }
      if (plugsMissing.length > 0) {
        reasonsVi.push(`bù ${plugsMissing.join('/')}`);
        reasonsEn.push(`fixes missing ${plugsMissing.join('/')}`);
      }

      // Remove exactly 1 copy of a and 1 copy of b for leftover list
      const leftover = [...craftableComps];
      const ia = leftover.indexOf(a);
      if (ia >= 0) leftover.splice(ia, 1);
      const ib = leftover.indexOf(b);
      if (ib >= 0) leftover.splice(ib, 1);

      const holder = findBestHolder(item, units, index, lang);
      // Real Challenger item frequency tie-breaker
      if (metaSnapshot && holder.unitId) {
        const uStats = metaSnapshot.unit_item_stats[holder.unitId];
        const hit = uStats?.top_items.find((x) => x.item_id === item.id);
        if (hit) {
          score += Math.round(hit.pick_rate * 16);
          reasonsVi.push(`VN2+KR ${Math.round(hit.pick_rate * 100)}%`);
          reasonsEn.push(`VN2+KR ${Math.round(hit.pick_rate * 100)}%`);
        }
      }
      const carouselTarget = pickCarouselTarget(leftover, item.id, desiredItems, index, lang);

      scored.push({
        item,
        recipeIds: [a, b],
        targetUnitId: holder.unitId,
        targetUnitName: holder.unitName,
        leftoverIds: leftover,
        carouselTarget,
        reasonVi: reasonsVi.length > 0 ? reasonsVi.join(' · ') : 'giữ nhịp sớm nếu cần tiết kiệm máu',
        reasonEn: reasonsEn.length > 0 ? reasonsEn.join(' · ') : 'serviceable tempo slam to save HP',
        score,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 3);

  let holdAdviceVi: string | null = null;
  let holdAdviceEn: string | null = null;
  if (hasEmblemPiece) {
    holdAdviceVi = 'Đang cầm Xẻng/Chảo: ưu tiên ghép Ấn mở mốc tộc thay vì ghép đồ thường.';
    holdAdviceEn = 'Holding Spatula/Pan: prioritize a trait-breaking Emblem before slamming generic items.';
  } else if (stage === 'stage2' && top.length > 0 && top[0].score < 28) {
    holdAdviceVi = 'Cân nhắc giữ mảnh qua vòng đi chợ 2-4 vì các cặp hiện tại chưa tối ưu cho chủ lực.';
    holdAdviceEn = 'Consider holding components until 2-4 carousel; current pairs have low carry synergy.';
  }

  return { slams: top, holdAdviceVi, holdAdviceEn };
}

export interface SpatulaVerdict {
  action: 'TAKE' | 'SKIP';
  reasonVi: string;
  reasonEn: string;
}

export function evaluateSpatulaDecision(params: {
  heldComponents: string[];
  activeTraits: ActiveTraitStatus[];
  encounterId?: EncounterId;
  stage: number;
  hp: number;
  index: BuilderIndex;
}): SpatulaVerdict {
  const { heldComponents, activeTraits, encounterId, stage, hp } = params;
  const hasSpatOrPan = heldComponents.includes('spatula') || heldComponents.includes('frying_pan');
  const enc = getEncounterMeta(encounterId);

  if (hasSpatOrPan) {
    return {
      action: 'TAKE',
      reasonVi: 'Đang cầm sẵn 1 Xẻng/Chảo: lấy thêm để chốt +1 ô đội hình (Vương Miện/Áo Choàng)!',
      reasonEn: 'Holding 1 Spatula/Pan: take a 2nd for +1 max team size!',
    };
  }
  const nearTrait = activeTraits.find(
    (t) => t.trait.category !== 'solo_artist' && t.nextMin !== null && t.count + 1 === t.nextMin && t.count >= 2,
  );
  if (nearTrait) {
    return {
      action: 'TAKE',
      reasonVi: `Xẻng/Chảo mở thẳng mốc ${nearTrait.nextMin} ${nearTrait.trait.viName || nearTrait.trait.name}.`,
      reasonEn: `Unlocks ${nearTrait.nextMin} ${nearTrait.trait.name} breakpoint directly.`,
    };
  }
  if (enc.spatBonus >= 15 && hp >= 40) {
    return {
      action: 'TAKE',
      reasonVi: `Lobby ${enc.shortVi} trần cao: ưu tiên Xẻng/Chảo hướng ấn mốc lớn hoặc +1 ô.`,
      reasonEn: `High-cap ${enc.shortEn} lobby: Spatula/Pan unlocks late-game cap.`,
    };
  }
  if (stage <= 2 && hp <= 60) {
    return {
      action: 'SKIP',
      reasonVi: 'Ưu tiên mảnh đồ chiến đấu ghép ngay giữ máu; đừng ôm Xẻng chết.',
      reasonEn: 'Skip for an immediate combat component to save HP.',
    };
  }
  return {
    action: 'SKIP',
    reasonVi: 'Chưa có mốc tộc sắp chốt: ưu tiên đồ hoàn chỉnh/mảnh BIS cho carry.',
    reasonEn: 'No active breakpoint to close; take a carry/tank component instead.',
  };
}
