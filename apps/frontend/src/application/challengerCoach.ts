// Live Challenger-voice offline Coach engine reading live Builder + Match state.
// Zero AI filler greetings; blunt, actionable, high-elo VI/EN feedback.

import type { UiLang } from '../domain/entities/tft';
import type { AugmentBalanceReport } from '../domain/rules/augmentClassifier';
import type { BenchSellSuggestion, BenchUnit } from '../domain/rules/benchEngine';
import {
  STAGE_LABELS,
  type ActiveTraitStatus,
  type BoardUtilityReport,
  type BreakpointCloser,
  type BuilderIndex,
  type HexUnit,
  type PositioningWarning,
  type StageKey,
} from '../domain/rules/boardRules';
import type { EconReport, MatchState } from '../domain/rules/econEngine';
import type { SlamReport } from '../domain/rules/itemSlamEngine';
import { planCounterPositioning, type CounterPlan } from '../domain/rules/positioningEngine';
import type { RollOddsResult } from '../domain/rules/rollOddsEngine';
import type { MatchedPlaybook } from '../domain/rules/set19Playbooks';
import { getContextualRuleForSpot } from '../domain/rules/tftEncyclopedia';

export interface LiveCoachContext {
  stage: StageKey;
  level: number;
  units: HexUnit[];
  bench: Array<BenchUnit | null>;
  heldComponents: string[];
  completedItemBag?: string[];
  augments?: string[];
  activeTraits: ActiveTraitStatus[];
  closers: BreakpointCloser[];
  excessTraits: ActiveTraitStatus[];
  utility: BoardUtilityReport;
  positioningWarnings: PositioningWarning[];
  matchedPlaybooks: MatchedPlaybook[];
  slamReport: SlamReport;
  matchMode: boolean;
  match: MatchState;
  econ: EconReport;
  sellSuggestion: BenchSellSuggestion | null;
  topRollOdds: RollOddsResult | null;
  augmentBalance: AugmentBalanceReport;
  index: BuilderIndex;
}

export interface LiveBriefingLine {
  label: string;
  text: string;
}

export interface CoachReply {
  text: string;
  counterPlan?: CounterPlan;
}

export function buildLiveBriefing(ctx: LiveCoachContext, lang: UiLang): LiveBriefingLine[] {
  const lines: LiveBriefingLine[] = [];
  const topPb = ctx.matchedPlaybooks[0]?.playbook ?? null;
  const stagePlan = topPb?.stages[ctx.stage] ?? null;

  // Optional line 0 when Match Mode is ON: Econ & Roll Odds
  if (ctx.matchMode) {
    const rollNote = ctx.topRollOdds
      ? (ctx.topRollOdds.isSevenCostUnlock
          ? (lang === 'vi' ? ctx.topRollOdds.noteVi : ctx.topRollOdds.noteEn)
          : (lang === 'vi'
              ? `Roll ${ctx.index.unitsById.get(ctx.topRollOdds.unitId)?.viName ?? ''}: ${ctx.topRollOdds.noteVi}`
              : `Roll ${ctx.index.unitsById.get(ctx.topRollOdds.unitId)?.displayName ?? ''}: ${ctx.topRollOdds.noteEn}`))
      : '';
    const sellNote = ctx.sellSuggestion
      ? ` ${lang === 'vi' ? ctx.sellSuggestion.reasonVi : ctx.sellSuggestion.reasonEn}`
      : '';
    const stageNum = ctx.stage === 'stage2' ? 2 : ctx.stage === 'stage3' ? 3 : ctx.stage === 'stage4' ? 4 : 5;
    const ruleTip = getContextualRuleForSpot(ctx.match.hp, ctx.match.gold, stageNum, ctx.augmentBalance, lang);
    lines.push({
      label: lang === 'vi' ? 'Kinh tế & Roll' : 'Econ & Roll',
      text: lang === 'vi'
        ? `${ctx.match.gold}g (+${ctx.econ.interest}g lợi tức, chuỗi +${ctx.econ.streakGold}g, ~${ctx.econ.livesLeft} mạng). ${ctx.econ.reasonVi}${ruleTip ? ` ${ruleTip}` : ''}${sellNote}${rollNote ? ` ${rollNote}` : ''}`
        : `${ctx.match.gold}g (+${ctx.econ.interest}g int, +${ctx.econ.streakGold}g streak, ~${ctx.econ.livesLeft} lives). ${ctx.econ.reasonEn}${ruleTip ? ` ${ruleTip}` : ''}${sellNote}${rollNote ? ` ${rollNote}` : ''}`,
    });
  }

  // Slam & Carousel
  let slamText: string;
  const topSlam = ctx.slamReport.slams[0];
  if (topSlam) {
    const itName = lang === 'vi' ? topSlam.item.viName : topSlam.item.name;
    const target = topSlam.targetUnitName
      ? (lang === 'vi' ? ` cho ${topSlam.targetUnitName}` : ` on ${topSlam.targetUnitName}`)
      : '';
    const car = topSlam.carouselTarget
      ? (lang === 'vi'
          ? ` Đi chợ nhặt ${topSlam.carouselTarget.componentName} ghép ${topSlam.carouselTarget.resultItem.viName}.`
          : ` Carousel: ${topSlam.carouselTarget.componentName} -> ${topSlam.carouselTarget.resultItem.name}.`)
      : '';
    slamText = lang === 'vi'
      ? `Ghép ${itName}${target} (${topSlam.reasonVi}).${car}`
      : `Slam ${itName}${target} (${topSlam.reasonEn}).${car}`;
  } else if (ctx.slamReport.holdAdviceVi) {
    slamText = lang === 'vi' ? ctx.slamReport.holdAdviceVi : (ctx.slamReport.holdAdviceEn ?? '');
  } else {
    slamText = lang === 'vi'
      ? 'Bỏ 2+ mảnh vào ô Mảnh đồ để tính đường ghép + đi chợ.'
      : 'Add 2+ components to compute slam + carousel priority.';
  }
  lines.push({ label: lang === 'vi' ? 'Đồ & Đi Chợ' : 'Slam & Carousel', text: slamText });

  // Board, Utility, +1 Closer (100% VI traits) & Augment balance
  const missingUtil: string[] = [];
  if (!ctx.utility.sunder.active) missingUtil.push(lang === 'vi' ? 'Giảm Giáp' : 'Sunder');
  if (!ctx.utility.shred.active) missingUtil.push(lang === 'vi' ? 'Giảm Kháng' : 'Shred');
  if (!ctx.utility.wound.active) missingUtil.push(lang === 'vi' ? 'Vết Thương Sâu' : 'Wound');

  const augWarn = lang === 'vi' ? ctx.augmentBalance.warningVi : ctx.augmentBalance.warningEn;

  let boardText: string;
  if (ctx.positioningWarnings.length > 0) {
    boardText = lang === 'vi' ? ctx.positioningWarnings[0].msgVi : ctx.positioningWarnings[0].msgEn;
  } else if (ctx.closers.length > 0) {
    const c = ctx.closers[0];
    const traitList = (lang === 'vi' ? c.closesTraitsVi : c.closesTraits).join(', ');
    boardText = lang === 'vi'
      ? `Kẹp ${c.unit.viName} (${c.unit.cost}g) kích thêm ${traitList}.${missingUtil.length ? ` Thiếu: ${missingUtil.join(', ')}.` : ''}`
      : `Add ${c.unit.displayName} (${c.unit.cost}g) to close ${traitList}.${missingUtil.length ? ` Missing: ${missingUtil.join(', ')}.` : ''}`;
  } else if (missingUtil.length > 0 && ctx.units.length > 0) {
    boardText = lang === 'vi'
      ? `Thiếu: ${missingUtil.join(', ')}. Bù bằng đồ hoặc Vladimir/Malzahar/Annie.`
      : `Missing utility: ${missingUtil.join(', ')}. Cover via item slam or Vladimir/Malzahar/Annie.`;
  } else {
    boardText = lang === 'vi'
      ? `Đủ bộ khung cơ bản (${ctx.units.length}/${ctx.level} ô).`
      : `Core frame intact (${ctx.units.length}/${ctx.level} slots).`;
  }
  if (augWarn) boardText += ` ${augWarn}`;
  lines.push({ label: lang === 'vi' ? 'Bàn, Tộc & Lõi' : 'Board & Augs', text: boardText });

  // Stage Tempo
  if (!ctx.matchMode) {
    const altPb = ctx.matchedPlaybooks[1]?.playbook ?? null;
    const tempoText = stagePlan && topPb
      ? (lang === 'vi'
          ? `${stagePlan.levelTarget}: ${stagePlan.planVi}${altPb ? ` Bị tranh thì xoay ${altPb.nameVi}.` : ''}`
          : `${stagePlan.levelTarget}: ${stagePlan.planEn}${altPb ? ` Contested pivot: ${altPb.nameEn}.` : ''}`)
      : (lang === 'vi'
          ? `Mục tiêu ${STAGE_LABELS[ctx.stage].vi}: giữ lợi tức ổn định trước mốc roll lớn.`
          : `${STAGE_LABELS[ctx.stage].en}: protect econ into your main roll checkpoint.`);
    lines.push({ label: lang === 'vi' ? 'Nhịp Vòng' : 'Stage Tempo', text: tempoText });
  }

  return lines;
}

export function deriveQuickPrompts(ctx: LiveCoachContext, lang: UiLang): string[] {
  const st = ctx.stage === 'stage2' ? '2-1' : ctx.stage === 'stage3' ? '3-2' : ctx.stage === 'stage4' ? '4-2' : '5-1';
  const topPb = ctx.matchedPlaybooks[0]?.playbook;
  if (lang === 'vi') {
    return [
      `Bàn này vòng ${st} ghép đồ gì, bị tranh bài thì xoay sao?`,
      topPb ? `Ai cầm đồ tạm trước khi lên ${ctx.index.unitsById.get(topPb.carryId)?.viName ?? 'chủ lực'}?` : 'Ai nên cầm đồ tạm trên bàn này?',
      'Gặp địch đột kích hoặc AoE xếp bàn thế nào?',
    ];
  }
  return [
    `Best slam at ${st} and pivot if contested?`,
    topPb ? `Who holds items until ${ctx.index.unitsById.get(topPb.carryId)?.displayName ?? 'carry'}?` : 'Best early item holder?',
    'How to position against dive or AoE?',
  ];
}

export function answerChallengerQuestion(question: string, ctx: LiveCoachContext, lang: UiLang): CoachReply {
  const q = question.toLowerCase();
  const topPb = ctx.matchedPlaybooks[0]?.playbook ?? null;
  const altPb = ctx.matchedPlaybooks[1]?.playbook ?? null;
  const topSlam = ctx.slamReport.slams[0];
  const stLabel = ctx.stage === 'stage2' ? '2-1' : ctx.stage === 'stage3' ? '3-2' : ctx.stage === 'stage4' ? '4-2' : '5-1';

  const parts: string[] = [];
  let counterPlan: CounterPlan | undefined;

  const asksCounter = /enemy_|địch|khắc chế|đột kích|aoe|siêu tank|baron 7g|bên trái|bên phải|cánh trái|cánh phải|assassin|dive|left side|right side|supertank/.test(q);
  const asksItem = /đồ|ghep|ghép|slam|item|giữ mảnh|greed|carousel|đi chợ/.test(q);
  const asksPivot = /tranh|xoay|pivot|contested|quay/.test(q);
  const asksHolder = /cầm đồ|holder|tạm|chuyển đồ|carry/.test(q);
  const asksPos = /xếp|vị trí|pos|hàng|corner|góc/.test(q);
  const asksEcon = /roll|tiền|vàng|lợi tức|mạng|lên cấp|econ|gold|interest/.test(q);

  if (asksCounter && ctx.units.length > 0) {
    counterPlan = planCounterPositioning(question, ctx.units, ctx.index, lang);
    const cItem = ctx.index.itemsById.get(counterPlan.counterItemId);
    parts.push(
      lang === 'vi'
        ? `${counterPlan.summaryVi}${cItem ? ` Đồ khắc chế gợi ý: **${cItem.viName}**.` : ''}`
        : `${counterPlan.summaryEn}${cItem ? ` Counter item: **${cItem.name}**.` : ''}`,
    );
  }

  if (asksEcon && ctx.matchMode) {
    parts.push(
      lang === 'vi'
        ? `Hiện tại ${ctx.match.gold}g (+${ctx.econ.interest}g lợi tức, ~${ctx.econ.livesLeft} mạng). ${ctx.econ.reasonVi}`
        : `Currently ${ctx.match.gold}g (+${ctx.econ.interest}g interest, ~${ctx.econ.livesLeft} lives). ${ctx.econ.reasonEn}`,
    );
  }

  if (asksItem || (!asksCounter && !asksPivot && !asksHolder && !asksPos && !asksEcon)) {
    if (topSlam) {
      const itName = lang === 'vi' ? topSlam.item.viName : topSlam.item.name;
      const car = topSlam.carouselTarget
        ? (lang === 'vi'
            ? ` Đi chợ: ${topSlam.carouselTarget.componentName} (-> ${topSlam.carouselTarget.resultItem.viName}).`
            : ` Carousel: ${topSlam.carouselTarget.componentName} (-> ${topSlam.carouselTarget.resultItem.name}).`)
        : '';
      parts.push(
        lang === 'vi'
          ? `Ghép ngay **${itName}**${topSlam.targetUnitName ? ` cho ${topSlam.targetUnitName}` : ''} vì ${topSlam.reasonVi}.${car}`
          : `Slam **${itName}**${topSlam.targetUnitName ? ` on ${topSlam.targetUnitName}` : ''}: ${topSlam.reasonEn}.${car}`,
      );
    } else if (ctx.slamReport.holdAdviceVi) {
      parts.push(lang === 'vi' ? ctx.slamReport.holdAdviceVi : (ctx.slamReport.holdAdviceEn ?? ''));
    } else {
      parts.push(
        lang === 'vi'
          ? `Ở ${stLabel} chưa có cặp mảnh: ưu tiên đồ tank giữ máu (Giáp Máu / Áo Choàng Lửa) hoặc đồ Mana flex.`
          : `No pairs at ${stLabel}: default to flex frontline (Warmog's / Sunfire) or mana slam.`,
      );
    }
  }

  if (asksPivot) {
    if (altPb) {
      parts.push(
        lang === 'vi'
          ? `Bị tranh ${topPb?.nameVi ?? 'bài chính'}: giữ bộ đồ đang có, xoay sang **${altPb.nameVi}** (${altPb.stages[ctx.stage].levelTarget}). ${altPb.stages[ctx.stage].planVi}`
          : `If ${topPb?.nameEn ?? 'primary'} is contested, pivot into **${altPb.nameEn}** (${altPb.stages[ctx.stage].levelTarget}). ${altPb.stages[ctx.stage].planEn}`,
      );
    } else {
      parts.push(
        lang === 'vi'
          ? 'Bị tranh thì roll sớm hơn 1 nhịp hoặc flex 5g lên Smeech/Baron.'
          : 'If contested, roll one turn earlier or flex 5g units into Smeech/Baron.',
      );
    }
  }

  if (asksHolder) {
    const note = ctx.matchedPlaybooks[0];
    if (note?.holderNoteVi) {
      parts.push(lang === 'vi' ? note.holderNoteVi : (note.holderNoteEn ?? ''));
    } else {
      const carry = ctx.units[0] ? ctx.index.unitsById.get(ctx.units[0].unitId) : null;
      parts.push(
        carry
          ? (lang === 'vi'
              ? `Đưa đồ tạm cho **${carry.viName}** (vai trò ${carry.role}) rồi dùng Chuyển đồ ở Vòng 4.`
              : `Hold items on **${carry.displayName}** (${carry.role}) and use Transfer Items on Stage 4.`)
          : (lang === 'vi' ? 'Thả tướng đầu trận lên bàn để chọn đúng người cầm đồ.' : 'Drop an opener onto the board first.'),
      );
    }
  }

  if (asksPos && !asksCounter) {
    if (ctx.positioningWarnings.length > 0) {
      parts.push(ctx.positioningWarnings.slice(0, 2).map((w) => (lang === 'vi' ? w.msgVi : w.msgEn)).join('. '));
    } else {
      parts.push(
        lang === 'vi'
          ? 'Tuyến đầu (tầm 1-2) gom Hàng 0, carry tầm xa (3+) giấu góc Hàng 3.'
          : 'Keep range 1-2 on Row 0 and tuck range 3+ carries into Row 3 corners.',
      );
    }
  }

  return { text: parts.join('\n'), counterPlan };
}

export function serializeBoardForLocalCoach(question: string, ctx: LiveCoachContext): string {
  const unitList = ctx.units
    .map((u) => {
      const cu = ctx.index.unitsById.get(u.unitId);
      const items = u.itemIds.map((iid) => ctx.index.itemsById.get(iid)?.name ?? iid).join('/');
      return `${cu?.displayName ?? u.unitId}:${u.star ?? 1}*@r${u.row}c${u.col}${items ? `[${items}]` : ''}`;
    })
    .join(', ');
  const bag = ctx.heldComponents.map((cid) => ctx.index.itemsById.get(cid)?.name ?? cid).join(', ');
  const matchInfo = ctx.matchMode ? ` | Match ${ctx.match.stage}-${ctx.match.round} HP=${ctx.match.hp} Gold=${ctx.match.gold}g Streak=${ctx.match.streak}` : '';
  return `[LIVE BUILDER] ${ctx.stage} Lvl ${ctx.level}${matchInfo} | Board: ${unitList || 'empty'} | Bag: ${bag || 'none'} | Question: ${question}`;
}
