import React, { memo } from 'react';
import { Coins, Sparkles } from 'lucide-react';
import type { UiLang } from '../api/types';
import {
  sellUnitGold,
  type BenchSellSuggestion,
  type BenchUnit,
  type CopyCountInfo,
  type MergeCandidate,
} from '../builder/benchEngine';
import type { BuilderIndex } from '../builder/boardRules';
import type { ConsumableKind } from '../builder/consumablesEngine';
import type { RollOddsResult } from '../builder/rollOddsEngine';

interface BenchBarProps {
  bench: Array<BenchUnit | null>;
  index: BuilderIndex;
  lang: UiLang;
  copiesMap: Map<string, CopyCountInfo>;
  mergeCandidates: MergeCandidate[];
  sellSuggestion: BenchSellSuggestion | null;
  topRollOdds: RollOddsResult | null;
  contestedMode: boolean;
  armedConsumable?: ConsumableKind | null;
  onToggleContested: () => void;
  onDropToBench: (benchIdx: number, data: { unitId?: string; fromBoard?: string; fromBench?: number; consumable?: ConsumableKind }) => void;
  onSellDrop: (data: { fromBoard?: string; fromBench?: number }) => void;
  onClickBenchSlot: (benchIdx: number) => void;
  onMerge: (candidate: MergeCandidate) => void;
  onApplySellSuggestion: (suggestion: BenchSellSuggestion) => void;
}

const STAR_COLOR: Record<number, string> = {
  1: 'text-ink-muted',
  2: 'text-[oklch(0.78_0.06_240)]',
  3: 'text-amber-accent',
  4: 'text-[oklch(0.84_0.09_315)]',
};

const BenchSlot = memo(function BenchSlot({
  idx,
  slot,
  index,
  lang,
  copyInfo,
  isSellHighlight,
  isConsumableTarget,
  onDrop,
  onClick,
}: {
  idx: number;
  slot: BenchUnit | null;
  index: BuilderIndex;
  lang: UiLang;
  copyInfo: CopyCountInfo | null;
  isSellHighlight: boolean;
  isConsumableTarget: boolean;
  onDrop: (idx: number, e: React.DragEvent) => void;
  onClick: (idx: number) => void;
}) {
  const unit = slot ? index.unitsById.get(slot.unitId) : null;
  const sellVal = unit && slot ? sellUnitGold(unit.cost, slot.star) : 0;

  return (
    <div
      draggable={Boolean(slot)}
      onDragStart={slot ? (e) => e.dataTransfer.setData('application/x-bench-move', String(idx)) : undefined}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => onDrop(idx, e)}
      onClick={() => onClick(idx)}
      title={
        unit && slot
          ? `${lang === 'vi' ? unit.viName : unit.displayName} ${slot.star}★ (${sellVal}g)${copyInfo?.isPair ? ' · Cặp' : ''}`
          : lang === 'vi'
            ? `Ô chờ ${idx + 1}`
            : `Bench ${idx + 1}`
      }
      className={`relative h-11 rounded border flex items-center justify-center overflow-hidden cursor-pointer ${
        isConsumableTarget
          ? 'border-amber-accent bg-amber-soft/50'
          : isSellHighlight
            ? 'border-warn bg-warn-soft/35'
            : unit
              ? 'border-border-strong bg-canvas hover:border-amber-border'
              : 'border-dashed border-border bg-canvas/40'
      }`}
    >
      {unit && slot && (
        <>
          <img
            src={unit.icon}
            alt={unit.displayName}
            decoding="async"
            className="w-full h-full object-cover pointer-events-none"
          />
          <span
            className={`absolute top-0 left-0.5 text-[8px] font-mono leading-none pointer-events-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)] ${STAR_COLOR[slot.star] ?? STAR_COLOR[1]}`}
          >
            {'★'.repeat(slot.star)}
          </span>
          {copyInfo && (copyInfo.isPair || copyInfo.nearThreeStar) && (
            <span className="absolute bottom-0 right-0 px-0.5 text-[8px] font-mono bg-canvas/90 text-amber-accent leading-tight pointer-events-none">
              {copyInfo.totalCopies}/{copyInfo.totalCopies < 3 ? 3 : 9}
            </span>
          )}
        </>
      )}
    </div>
  );
});

export function BenchBar({
  bench,
  index,
  lang,
  copiesMap,
  mergeCandidates,
  sellSuggestion,
  topRollOdds,
  contestedMode,
  armedConsumable = null,
  onToggleContested,
  onDropToBench,
  onSellDrop,
  onClickBenchSlot,
  onMerge,
  onApplySellSuggestion,
}: BenchBarProps) {
  const sellSet = new Set(sellSuggestion?.sellIndices ?? []);

  const handleDropSlot = (idx: number, e: React.DragEvent) => {
    e.preventDefault();
    const consumable = e.dataTransfer.getData('application/x-tft-consumable') as ConsumableKind | '';
    const fromBoard = e.dataTransfer.getData('application/x-hex-move');
    const fromBenchRaw = e.dataTransfer.getData('application/x-bench-move');
    const unitId = e.dataTransfer.getData('application/x-tft-unit');
    onDropToBench(idx, {
      unitId: unitId || undefined,
      fromBoard: fromBoard || undefined,
      fromBench: fromBenchRaw !== '' ? Number(fromBenchRaw) : undefined,
      consumable: consumable || undefined,
    });
  };

  const handleSellZoneDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const fromBoard = e.dataTransfer.getData('application/x-hex-move');
    const fromBenchRaw = e.dataTransfer.getData('application/x-bench-move');
    onSellDrop({
      fromBoard: fromBoard || undefined,
      fromBench: fromBenchRaw !== '' ? Number(fromBenchRaw) : undefined,
    });
  };

  return (
    <div className="w-full max-w-[780px] mx-auto space-y-1.5 pt-2 border-t border-border/60">
      {/* 9-slot bench + Sell drop zone */}
      <div className="grid grid-cols-10 gap-1.5">
        {bench.map((slot, idx) => (
          <BenchSlot
            key={idx}
            idx={idx}
            slot={slot}
            index={index}
            lang={lang}
            copyInfo={slot ? copiesMap.get(slot.unitId) ?? null : null}
            isSellHighlight={sellSet.has(idx)}
            isConsumableTarget={Boolean(armedConsumable && slot && armedConsumable !== 'anvil')}
            onDrop={handleDropSlot}
            onClick={onClickBenchSlot}
          />
        ))}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleSellZoneDrop}
          title={lang === 'vi' ? 'Thả tướng vào đây để bán lấy vàng' : 'Drop unit here to sell'}
          className="h-11 rounded border border-dashed border-amber-border/55 bg-canvas/60 flex flex-col items-center justify-center text-[9px] font-mono text-amber-accent"
        >
          <Coins className="w-3 h-3" strokeWidth={1.75} />
          <span>{lang === 'vi' ? 'Bán' : 'Sell'}</span>
        </div>
      </div>

      {/* Action strip: Merge candidates, Sell-for-Interest, Roll Odds */}
      {(mergeCandidates.length > 0 || sellSuggestion || topRollOdds) && (
        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
          {mergeCandidates.map((mc) => {
            const u = index.unitsById.get(mc.unitId);
            if (!u) return null;
            return (
              <button
                key={`${mc.unitId}-${mc.star}`}
                type="button"
                onClick={() => onMerge(mc)}
                className="inline-flex items-center gap-1 font-mono font-semibold px-2 py-0.5 rounded border border-amber-border bg-amber-soft text-amber-accent hover:bg-elevated cursor-pointer"
              >
                <Sparkles className="w-3 h-3" strokeWidth={1.75} />
                <span>
                  {lang === 'vi' ? 'Gộp' : 'Merge'} {lang === 'vi' ? u.viName : u.displayName} -&gt; {mc.targetStar}★
                </span>
              </button>
            );
          })}

          {sellSuggestion && (
            <button
              type="button"
              onClick={() => onApplySellSuggestion(sellSuggestion)}
              className="font-mono px-2 py-0.5 rounded border border-warn/40 bg-warn-soft/50 text-warn hover:bg-warn-soft cursor-pointer"
            >
              {lang === 'vi' ? sellSuggestion.reasonVi : sellSuggestion.reasonEn}
            </button>
          )}

          {topRollOdds && (
            <div className="inline-flex items-center gap-1.5 font-mono px-2 py-0.5 rounded border border-border bg-canvas text-ink-secondary">
              <span className="text-ink font-semibold">
                {lang === 'vi'
                  ? index.unitsById.get(topRollOdds.unitId)?.viName
                  : index.unitsById.get(topRollOdds.unitId)?.displayName}
              </span>
              <span className="tabular-nums">
                {lang === 'vi' ? topRollOdds.noteVi : topRollOdds.noteEn}
              </span>
              {!topRollOdds.isSevenCostUnlock && (
                <button
                  type="button"
                  onClick={onToggleContested}
                  className={`px-1 py-0.25 rounded border text-[9.5px] cursor-pointer ${
                    contestedMode
                      ? 'border-danger/45 bg-danger-soft text-danger'
                      : 'border-border bg-surface text-ink-muted hover:text-ink'
                  }`}
                >
                  {lang === 'vi' ? (contestedMode ? 'Tranh 3 bản' : 'Không tranh') : (contestedMode ? '-3 contested' : 'Open')}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
