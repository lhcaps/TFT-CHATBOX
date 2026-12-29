// Live Challenger-voice offline Coach engine reading live Builder state.
// Zero AI filler greetings; blunt, actionable, high-elo VI/EN feedback.

import type { UiLang } from '../api/types';
import {
  STAGE_LABELS,
  type ActiveTraitStatus,
  type BoardUtilityReport,
  type BreakpointCloser,
  type BuilderIndex,
  type HexUnit,
  type PositioningWarning,
  type StageKey,
} from './boardRules';
import type { SlamReport } from './itemSlamEngine';
import type { MatchedPlaybook } from './set19Playbooks';

export interface LiveCoachContext {
  stage: StageKey;
  level: number;
  units: HexUnit[];
  heldComponents: string[];
  activeTraits: ActiveTraitStatus[];
  closers: BreakpointCloser[];
  excessTraits: ActiveTraitStatus[];
  utility: BoardUtilityReport;
  positioningWarnings: PositioningWarning[];
  matchedPlaybooks: MatchedPlaybook[];
  slamReport: SlamReport;
  index: BuilderIndex;
}

export interface LiveBriefingLine {
  label: string;
  text: string;
}

export function buildLiveBriefing(ctx: LiveCoachContext, lang: UiLang): LiveBriefingLine[] {
  const topPb = ctx.matchedPlaybooks[0]?.playbook ?? null;
  const stagePlan = topPb?.stages[ctx.stage] ?? null;

  // Line 1: Slam & Carousel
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

  // Line 2: Board, Utility, +1 Closer or Positioning
  const missingUtil: string[] = [];
  if (!ctx.utility.sunder.active) missingUtil.push(lang === 'vi' ? 'Giảm Giáp' : 'Sunder');
  if (!ctx.utility.shred.active) missingUtil.push(lang === 'vi' ? 'Giảm Kháng' : 'Shred');
  if (!ctx.utility.wound.active) missingUtil.push(lang === 'vi' ? 'Vết Thương Sâu' : 'Wound');

  let boardText: string;
  if (ctx.positioningWarnings.length > 0) {
    boardText = lang === 'vi' ? ctx.positioningWarnings[0].msgVi : ctx.positioningWarnings[0].msgEn;
  } else if (ctx.closers.length > 0) {
    const c = ctx.closers[0];
    boardText = lang === 'vi'
      ? `Kẹp ${c.unit.viName} (${c.unit.cost}c) kích thêm ${c.closesTraits.join(', ')}.${missingUtil.length ? ` Thiếu: ${missingUtil.join(', ')}.` : ''}`
      : `Add ${c.unit.displayName} (${c.unit.cost}c) to close ${c.closesTraits.join(', ')}.${missingUtil.length ? ` Missing: ${missingUtil.join(', ')}.` : ''}`;
  } else if (missingUtil.length > 0 && ctx.units.length > 0) {
    boardText = lang === 'vi'
      ? `Bàn đang thiếu: ${missingUtil.join(', ')}. Ưu tiên bù bằng đồ hoặc Vladimir/Malzahar/Annie.`
      : `Missing utility: ${missingUtil.join(', ')}. Cover via item slam or Vladimir/Malzahar/Annie.`;
  } else {
    boardText = lang === 'vi'
      ? `Đủ bộ khung cơ bản (${ctx.units.length}/${ctx.level} ô). Kiểm tra lại mốc thừa trước khi roll.`
      : `Core frame intact (${ctx.units.length}/${ctx.level} slots). Trim excess traits before rolling.`;
  }

  // Line 3: Stage Tempo & Pivot
  const altPb = ctx.matchedPlaybooks[1]?.playbook ?? null;
  let tempoText: string;
  if (stagePlan && topPb) {
    tempoText = lang === 'vi'
      ? `${stagePlan.levelTarget}: ${stagePlan.planVi}${altPb ? ` Bị tranh thì xoay ${altPb.nameVi}.` : ''}`
      : `${stagePlan.levelTarget}: ${stagePlan.planEn}${altPb ? ` Contested pivot: ${altPb.nameEn}.` : ''}`;
  } else {
    tempoText = lang === 'vi'
      ? `Mục tiêu ${STAGE_LABELS[ctx.stage].vi}: giữ lợi tức ổn định trước mốc roll lớn.`
      : `${STAGE_LABELS[ctx.stage].en}: protect econ into your main roll checkpoint.`;
  }

  return [
    { label: lang === 'vi' ? 'Đồ & Đi Chợ' : 'Slam & Carousel', text: slamText },
    { label: lang === 'vi' ? 'Bàn & Tộc' : 'Board & Traits', text: boardText },
    { label: lang === 'vi' ? 'Nhịp Vòng' : 'Stage Tempo', text: tempoText },
  ];
}

export function deriveQuickPrompts(ctx: LiveCoachContext, lang: UiLang): string[] {
  const st = ctx.stage === 'stage2' ? '2-1' : ctx.stage === 'stage3' ? '3-2' : ctx.stage === 'stage4' ? '4-2' : '5-1';
  const topPb = ctx.matchedPlaybooks[0]?.playbook;
  if (lang === 'vi') {
    return [
      `Bàn này vòng ${st} ghép đồ gì, bị tranh bài thì xoay sao?`,
      topPb ? `Ai cầm đồ tạm tốt nhất trước khi lên ${ctx.index.unitsById.get(topPb.carryId)?.viName ?? 'chủ lực'}?` : 'Ai nên cầm đồ tạm trên bàn này?',
      'Nên giữ mảnh đi chợ hay ghép sớm giữ máu?',
    ];
  }
  return [
    `Best slam at ${st} and pivot if contested?`,
    topPb ? `Who holds items until ${ctx.index.unitsById.get(topPb.carryId)?.displayName ?? 'carry'}?` : 'Best early item holder on this board?',
    'Slam now for tempo or greed carousel?',
  ];
}

export function answerChallengerQuestion(question: string, ctx: LiveCoachContext, lang: UiLang): string {
  const q = question.toLowerCase();
  const topPb = ctx.matchedPlaybooks[0]?.playbook ?? null;
  const altPb = ctx.matchedPlaybooks[1]?.playbook ?? null;
  const topSlam = ctx.slamReport.slams[0];
  const stLabel = ctx.stage === 'stage2' ? '2-1' : ctx.stage === 'stage3' ? '3-2' : ctx.stage === 'stage4' ? '4-2' : '5-1';

  const parts: string[] = [];

  const asksItem = /đồ|ghep|ghép|slam|item|giữ mảnh|greed|carousel|đi chợ/.test(q);
  const asksPivot = /tranh|xoay|pivot|contested|quay/.test(q);
  const asksHolder = /cầm đồ|holder|tạm|chuyển đồ|carry/.test(q);
  const asksPos = /xếp|vị trí|pos|hàng|corner|góc/.test(q);
  const asksUnlock = /mở khóa|unlock|7-tiền|baron|sona|smeech|akali/.test(q);

  if (asksItem || (!asksPivot && !asksHolder && !asksPos && !asksUnlock)) {
    if (topSlam) {
      const itName = lang === 'vi' ? topSlam.item.viName : topSlam.item.name;
      const car = topSlam.carouselTarget
        ? (lang === 'vi'
            ? ` Mảnh dư hướng đi chợ: ${topSlam.carouselTarget.componentName} (-> ${topSlam.carouselTarget.resultItem.viName}).`
            : ` Leftover carousel target: ${topSlam.carouselTarget.componentName} (-> ${topSlam.carouselTarget.resultItem.name}).`)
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
          ? `Ở ${stLabel} chưa có cặp mảnh trong khay: ưu tiên ghép đồ tank giữ máu (Giáp Máu / Áo Choàng Lửa) hoặc đồ Mana flex.`
          : `No pairs in component bag at ${stLabel}: default to flex frontline (Warmog's / Sunfire) or mana slam.`,
      );
    }
  }

  if (asksPivot) {
    if (altPb) {
      parts.push(
        lang === 'vi'
          ? `Nếu bị tranh ${topPb?.nameVi ?? 'bài chính'}, giữ nguyên bộ đồ đang có và xoay sang **${altPb.nameVi}** (${altPb.stages[ctx.stage].levelTarget}). ${altPb.stages[ctx.stage].planVi}`
          : `If ${topPb?.nameEn ?? 'primary'} is contested, keep current slams and pivot into **${altPb.nameEn}** (${altPb.stages[ctx.stage].levelTarget}). ${altPb.stages[ctx.stage].planEn}`,
      );
    } else {
      parts.push(
        lang === 'vi'
          ? 'Bị tranh thì roll trước đối thủ 1 nhịp hoặc đánh flex tướng 5-tiền + Smeech/Baron.'
          : 'If contested, roll one turn earlier or play 5-cost flex into Smeech/Baron.',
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
              ? `Đưa đồ tạm cho **${carry.viName}** (hoặc tướng 1-2 vàng cùng vai trò ${carry.role}) rồi dùng Chuyển đồ ở Vòng 4.`
              : `Slam on **${carry.displayName}** (or a 1-2c ${carry.role} holder) and use Transfer Items on Stage 4.`)
          : (lang === 'vi'
              ? 'Thả tướng đầu trận lên bàn để chọn đúng người cầm đồ tạm.'
              : 'Drop your opener onto the hex board to pinpoint the exact holder.'),
      );
    }
  }

  if (asksPos) {
    if (ctx.positioningWarnings.length > 0) {
      parts.push(
        ctx.positioningWarnings
          .slice(0, 2)
          .map((w) => (lang === 'vi' ? w.msgVi : w.msgEn))
          .join('. '),
      );
    } else {
      parts.push(
        lang === 'vi'
          ? 'Tuyến đầu (tầm 1-2) gom Hàng 0, carry tầm xa (3+) giấu góc Hàng 3 né dồn sát thương.'
          : 'Keep range 1-2 units on Row 0 and tuck range 3+ carries in Row 3 corners.',
      );
    }
  }

  if (asksUnlock) {
    const locked = ctx.units
      .map((u) => ctx.index.unitsById.get(u.unitId))
      .filter((c): c is NonNullable<typeof c> => Boolean(c?.unlock));
    if (locked.length > 0) {
      parts.push(
        locked
          .slice(0, 2)
          .map((c) => `${lang === 'vi' ? c.viName : c.displayName}: ${lang === 'vi' ? c.unlock!.questVi : c.unlock!.quest}`)
          .join(' | '),
      );
    } else {
      parts.push(
        lang === 'vi'
          ? 'Mốc mở khóa nhanh: Annie 2 + 1 đồ (Tibbers), Ziggs 2 + 1 đồ (Kobuko), Malzahar 60k + 5 nhạc cụ (Baron).'
          : 'Fast unlocks: Annie 2 + 1 item (Tibbers), Ziggs 2 + 1 item (Kobuko), Malzahar 60k + 5 instruments (Baron).',
      );
    }
  }

  return parts.join('\n');
}

export function serializeBoardForLocalCoach(question: string, ctx: LiveCoachContext): string {
  const unitList = ctx.units
    .map((u) => {
      const cu = ctx.index.unitsById.get(u.unitId);
      const items = u.itemIds.map((iid) => ctx.index.itemsById.get(iid)?.name ?? iid).join('/');
      return `${cu?.displayName ?? u.unitId}@r${u.row}c${u.col}${items ? `[${items}]` : ''}`;
    })
    .join(', ');
  const bag = ctx.heldComponents.map((cid) => ctx.index.itemsById.get(cid)?.name ?? cid).join(', ');
  const missing = [
    !ctx.utility.sunder.active ? 'Sunder' : '',
    !ctx.utility.shred.active ? 'Shred' : '',
    !ctx.utility.wound.active ? 'Wound' : '',
  ].filter(Boolean).join(', ');
  return `[LIVE BUILDER] ${ctx.stage} Lvl ${ctx.level} | Board: ${unitList || 'empty'} | Bag: ${bag || 'none'} | Missing utility: ${missing || 'none'} | Question: ${question}`;
}
