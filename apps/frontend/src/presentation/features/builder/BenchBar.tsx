import React, { memo } from 'react';
import { Coins, Lock, LockOpen, Sparkles } from 'lucide-react';
import type { UiLang } from '../../../domain/entities/tft';
import type { CatalystStatusInfo, UnlockProgressInfo } from '../../../domain/entities/unlock';
import {
  sellUnitGold,
  type BenchSellSuggestion,
  type BenchUnit,
  type CopyCountInfo,
  type MergeCandidate,
} from '../../../domain/rules/benchEngine';
import type { BuilderIndex } from '../../../domain/rules/boardRules';
import type { ConsumableKind } from '../../../domain/rules/consumablesEngine';
import type { RollOddsResult } from '../../../domain/rules/rollOddsEngine';

interface BenchBarProps {
  bench: Array<BenchUnit | null>;
  index: BuilderIndex;
  lang: UiLang;
  copiesMap: Map<string, CopyCountInfo>;
  unlockByUnitId: Map<string, UnlockProgressInfo>;
  catalystsByUnitId: Map<string, CatalystStatusInfo>;
  mergeCandidates: MergeCandidate[];
  sellSuggestion: BenchSellSuggestion | null;
  topRollOdds: RollOddsResult | null;
  contestedMode: boolean;
  armedConsumable?: ConsumableKind | null;
  onToggleContested: () => void;
  onDropToBench: (
    benchIdx: number,
    data: {
      unitId?: string;
      itemId?: string;
      shelfComponent?: { compId: string; shelfIdx: number };
      fromBoard?: string;
      fromBench?: number;
      consumable?: ConsumableKind;
      itemMove?: { fromKind: 'board' | 'bench'; row?: number; col?: number; benchIdx?: number; itemIdx: number; itemId: string };
    },
  ) => void;
  onSellDrop: (data: { fromBoard?: string; fromBench?: number }) => void;
  onClickBenchSlot: (benchIdx: number) => void;
  onRightClickBenchSlot?: (benchIdx: number) => void;
  onUnequipBenchItem?: (benchIdx: number, itemIdx: number) => void;
  onHoverBenchSlot?: (benchIdx: number | null) => void;
  onMerge: (candidate: MergeCandidate) => void;
  onApplySellSuggestion: (suggestion: BenchSellSuggestion) => void;
}

const STAR_COLOR: Record<number, string> = {
  1: 'text-[#d98236]',
  2: 'text-[#e2e8f0]',
  3: 'text-[#fbbf24]',
  4: 'text-[#38bdf8]',
};

const BenchSlot = memo(function BenchSlot({
  idx,
  slot,
  index,
  lang,
  copyInfo,
  unlockInfo,
  catalystInfo,
  isSellHighlight,
  isConsumableTarget,
  onDrop,
  onClick,
  onRightClick,
  onHover,
  onUnequipItem,
}: {
  idx: number;
  slot: BenchUnit | null;
  index: BuilderIndex;
  lang: UiLang;
  copyInfo: CopyCountInfo | null;
  unlockInfo: UnlockProgressInfo | null;
  catalystInfo: CatalystStatusInfo | null;
  isSellHighlight: boolean;
  isConsumableTarget: boolean;
  onDrop: (idx: number, e: React.DragEvent) => void;
  onClick: (idx: number) => void;
  onRightClick?: (idx: number) => void;
  onHover?: (idx: number | null) => void;
  onUnequipItem?: (benchIdx: number, itemIdx: number) => void;
}) {
  const unit = slot ? index.unitsById.get(slot.unitId) : null;
  const sellVal = unit && slot ? sellUnitGold(unit.cost, slot.star) : 0;
  const isUnlockOpen = unlockInfo && (unlockInfo.status === 'ready' || unlockInfo.status === 'unlocked');

  return (
    <div
      draggable={Boolean(slot)}
      onDragStart={slot ? (e) => e.dataTransfer.setData('application/x-bench-move', String(idx)) : undefined}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => onDrop(idx, e)}
      onClick={() => onClick(idx)}
      onContextMenu={(e) => {
        if (slot && onRightClick) {
          e.preventDefault();
          onRightClick(idx);
        }
      }}
      onMouseEnter={() => onHover?.(slot ? idx : null)}
      onMouseLeave={() => onHover?.(null)}
      data-bench-slot={idx}
      title={
        unit && slot
          ? `${lang === 'vi' ? unit.viName : unit.displayName} ${slot.star}★ (${sellVal}g)${copyInfo?.isPair ? ' · Cặp' : ''}`
          : lang === 'vi'
            ? `Ô chờ ${idx + 1}`
            : `Bench ${idx + 1}`
      }
      className={`relative h-[clamp(44px,4.8dvh,58px)] rounded border flex items-center justify-center overflow-visible cursor-pointer ${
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
          <div className="w-full h-full rounded-[3px] overflow-hidden">
            <img
              src={unit.icon}
              alt={unit.displayName}
              decoding="async"
              className="w-full h-full object-cover pointer-events-none"
            />
          </div>
          <span
            className={`absolute -top-2 left-1/2 -translate-x-1/2 z-10 px-1 rounded bg-canvas/95 border border-border-strong text-[11px] font-mono leading-tight pointer-events-none ${STAR_COLOR[slot.star] ?? STAR_COLOR[1]}`}
          >
            {'★'.repeat(slot.star)}
          </span>
          {unlockInfo && (
            <span
              data-unlock-badge={unlockInfo.status}
              className={`absolute -top-1 -right-1 z-20 w-4 h-4 rounded-full border border-canvas flex items-center justify-center pointer-events-none ${
                isUnlockOpen ? 'bg-ok text-canvas' : 'bg-amber-accent text-canvas'
              }`}
            >
              {isUnlockOpen ? (
                <LockOpen className="w-2.5 h-2.5" strokeWidth={2.4} />
              ) : (
                <Lock className="w-2.5 h-2.5" strokeWidth={2.4} />
              )}
            </span>
          )}
          {!unlockInfo && catalystInfo?.hasLockedTarget && (
            <span
              data-catalyst-dot="true"
              className="absolute -top-0.5 -right-0.5 z-20 w-2.5 h-2.5 rounded-full bg-[#38bdf8] border border-canvas pointer-events-none"
            />
          )}
          {slot.itemIds.length > 0 && (
            <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-[1px]">
              {slot.itemIds.map((iid, iIdx) => {
                const it = index.itemsById.get(iid);
                if (!it) return null;
                return (
                  <img
                    key={`${iid}-${iIdx}`}
                    src={it.icon}
                    alt={it.name}
                    draggable
                    onDragStart={(e) => {
                      e.stopPropagation();
                      e.dataTransfer.setData(
                        'hexline/item-move',
                        JSON.stringify({ fromKind: 'bench', benchIdx: idx, itemIdx: iIdx, itemId: iid }),
                      );
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onUnequipItem?.(idx, iIdx);
                    }}
                    decoding="async"
                    className="w-4 h-4 rounded-[2px] border border-border-strong bg-canvas object-cover"
                  />
                );
              })}
            </div>
          )}
          {copyInfo && (copyInfo.isPair || copyInfo.nearThreeStar) && (
            <span className="absolute bottom-0 right-0 px-1 text-[10px] font-mono bg-canvas/95 text-amber-accent leading-tight pointer-events-none rounded-tl">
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
  unlockByUnitId,
  catalystsByUnitId,
  mergeCandidates,
  sellSuggestion,
  topRollOdds,
  contestedMode,
  armedConsumable = null,
  onToggleContested,
  onDropToBench,
  onSellDrop,
  onClickBenchSlot,
  onRightClickBenchSlot,
  onUnequipBenchItem,
  onHoverBenchSlot,
  onMerge,
  onApplySellSuggestion,
}: BenchBarProps) {
  const sellSet = new Set(sellSuggestion?.sellIndices ?? []);

  const handleDropSlot = (idx: number, e: React.DragEvent) => {
    e.preventDefault();
    const shelfRaw = e.dataTransfer.getData('application/x-tft-shelf-component');
    if (shelfRaw) {
      try {
        const parsed = JSON.parse(shelfRaw) as { compId: string; shelfIdx: number };
        onDropToBench(idx, { shelfComponent: parsed });
        return;
      } catch {
        // ignore
      }
    }
    const itemMoveRaw = e.dataTransfer.getData('hexline/item-move');
    if (itemMoveRaw) {
      try {
        const parsed = JSON.parse(itemMoveRaw);
        onDropToBench(idx, { itemMove: parsed });
        return;
      } catch {
        // ignore
      }
    }
    const itemId = e.dataTransfer.getData('application/x-tft-item');
    if (itemId) {
      onDropToBench(idx, { itemId });
      return;
    }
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
    <div className="w-full max-w-[820px] mx-auto space-y-1.5 pt-2 border-t border-border/60 shrink-0">
      <div className="grid grid-cols-10 gap-1.5">
        {bench.map((slot, idx) => (
          <BenchSlot
            key={idx}
            idx={idx}
            slot={slot}
            index={index}
            lang={lang}
            copyInfo={slot ? copiesMap.get(slot.unitId) ?? null : null}
            unlockInfo={slot ? unlockByUnitId.get(slot.unitId) ?? null : null}
            catalystInfo={slot ? catalystsByUnitId.get(slot.unitId) ?? null : null}
            isSellHighlight={sellSet.has(idx)}
            isConsumableTarget={Boolean(armedConsumable && slot && armedConsumable !== 'anvil')}
            onDrop={handleDropSlot}
            onClick={onClickBenchSlot}
            onRightClick={onRightClickBenchSlot}
            onHover={onHoverBenchSlot}
            onUnequipItem={onUnequipBenchItem}
          />
        ))}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleSellZoneDrop}
          title={lang === 'vi' ? 'Thả tướng vào đây để bán lấy vàng' : 'Drop unit here to sell'}
          className="h-[clamp(44px,4.8dvh,58px)] rounded border border-dashed border-amber-border/55 bg-canvas/60 flex flex-col items-center justify-center ui-text-xs font-mono text-amber-accent"
        >
          <Coins className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>{lang === 'vi' ? 'Bán' : 'Sell'}</span>
        </div>
      </div>

      {(mergeCandidates.length > 0 || sellSuggestion || topRollOdds) && (
        <div className="flex flex-wrap items-center gap-1.5 ui-text-xs">
          {mergeCandidates.map((mc) => {
            const u = index.unitsById.get(mc.unitId);
            if (!u) return null;
            return (
              <button
                key={`${mc.unitId}-${mc.star}`}
                type="button"
                onClick={() => onMerge(mc)}
                className="ui-btn gap-1 font-mono font-semibold px-2.5 rounded border border-amber-border bg-amber-soft text-amber-accent hover:bg-elevated cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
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
              className="ui-btn font-mono px-2.5 rounded border border-warn/40 bg-warn-soft/50 text-warn hover:bg-warn-soft cursor-pointer"
            >
              {lang === 'vi' ? sellSuggestion.reasonVi : sellSuggestion.reasonEn}
            </button>
          )}

          {topRollOdds && (
            <div className="inline-flex flex-wrap items-center gap-1.5 font-mono px-2 py-1 rounded border border-border bg-canvas text-ink-secondary">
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
                  className={`px-1.5 py-0.5 rounded border text-[11px] cursor-pointer ${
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
