import React, { memo, useEffect, useState } from 'react';
import { ArrowRightLeft, BookOpen, CheckCircle2, Dices, Lock, LockOpen, Plus, Sparkles, X } from 'lucide-react';
import { Popover } from '../../shared/ui/popover';
import type { UiLang } from '../../../domain/entities/tft';
import type { CatalystStatusInfo, UnlockProgressInfo } from '../../../domain/entities/unlock';
import { computeUnitEffectiveStats, type ClassifiedAugment } from '../../../domain/rules/augmentClassifier';
import { sellUnitGold } from '../../../domain/rules/benchEngine';
import type { BuilderIndex, HexUnit, PositioningWarning } from '../../../domain/rules/boardRules';
import {
  CONSUMABLES_META,
  getReforgeCandidates,
  type ConsumableKind,
} from '../../../domain/rules/consumablesEngine';
import {
  POSITIONING_PRESETS,
  type PositioningPresetId,
} from '../../../domain/rules/positioningEngine';
import { getRecommendedItemsForUnit, type PlaybookUnitSlot } from '../../../domain/rules/set19Playbooks';
import type { ChallengerMetaSnapshot } from '../../../infrastructure/loaders/metaSnapshotLoader';

export interface ItemMovePayload {
  fromKind: 'board' | 'bench';
  row?: number;
  col?: number;
  benchIdx?: number;
  itemIdx: number;
  itemId: string;
}

interface HexBoardProps {
  units: HexUnit[];
  ghostSlots: PlaybookUnitSlot[];
  warnings: PositioningWarning[];
  augments: string[];
  augClassMap: Map<string, ClassifiedAugment>;
  vn2Snapshot: ChallengerMetaSnapshot | null;
  unlockByUnitId: Map<string, UnlockProgressInfo>;
  catalystsByUnitId: Map<string, CatalystStatusInfo>;
  index: BuilderIndex;
  lang: UiLang;
  armedItemId: string | null;
  armedConsumable: ConsumableKind | null;
  dismissEpoch?: number;
  onCancelArm: () => void;
  onDropUnit: (unitId: string, row: number, col: number) => void;
  onQuickAddUnit?: (unitId: string) => void;
  onToggleUnlocked?: (unitId: string) => void;
  onHoverHex?: (coord: { row: number; col: number } | null) => void;
  onRightClickHex?: (row: number, col: number) => void;
  onEquipShelfComponent?: (row: number, col: number, compId: string, shelfIdx: number) => void;
  onMoveHex: (fromRow: number, fromCol: number, toRow: number, toCol: number) => void;
  onMoveBenchToHex?: (benchIdx: number, row: number, col: number) => void;
  onMoveEquippedItem: (payload: ItemMovePayload, toRow: number, toCol: number) => void;
  onRemoveHex: (row: number, col: number) => void;
  onSetStar: (row: number, col: number, star: 1 | 2 | 3 | 4) => void;
  onEquipItem: (row: number, col: number, itemId: string) => void;
  onUnequipItem: (row: number, col: number, itemIdx: number) => void;
  onToggleRadiant: (row: number, col: number, itemIdx: number) => void;
  onReforgeUnitItem: (row: number, col: number, itemIdx: number, replacementId: string | null) => void;
  onApplyConsumableToHex: (consumable: ConsumableKind, row: number, col: number) => void;
  onTransferItems: (fromRow: number, fromCol: number, toRow: number, toCol: number) => void;
  onApplyPreset: (preset: PositioningPresetId) => void;
  onInspectInCodex: (query: string) => void;
  onApplyStage?: () => void;
  stageNum?: string;
}

const COST_FILL: Record<number, string> = {
  1: 'oklch(0.45 0.014 255)',
  2: 'oklch(0.56 0.11 158)',
  3: 'oklch(0.56 0.11 240)',
  4: 'oklch(0.56 0.125 325)',
  5: 'oklch(0.72 0.145 72)',
  7: 'oklch(0.80 0.145 72)',
};

const STAR_COLOR: Record<number, string> = {
  1: '#d98236',
  2: '#e2e8f0',
  3: '#fbbf24',
  4: '#38bdf8',
};

interface HexCellProps {
  row: number;
  col: number;
  placed: HexUnit | null;
  ghost: PlaybookUnitSlot | null;
  warning: PositioningWarning | null;
  unlockInfo: UnlockProgressInfo | null;
  catalystInfo: CatalystStatusInfo | null;
  index: BuilderIndex;
  lang: UiLang;
  isArmedTarget: boolean;
  isSelected: boolean;
  onDragStartHex: (e: React.DragEvent, row: number, col: number) => void;
  onDragOverHex: (e: React.DragEvent) => void;
  onDropOnHex: (e: React.DragEvent, row: number, col: number) => void;
  onClickHex: (e: React.MouseEvent, row: number, col: number) => void;
  onCycleStar: (row: number, col: number) => void;
  onUnequipItem: (row: number, col: number, itemIdx: number) => void;
  onHoverHex?: (coord: { row: number; col: number } | null) => void;
  onRightClick?: (row: number, col: number) => void;
  onRemove: (row: number, col: number) => void;
}

const HexCell = memo(function HexCell({
  row,
  col,
  placed,
  ghost,
  warning,
  unlockInfo,
  catalystInfo,
  index,
  lang,
  isArmedTarget,
  isSelected,
  onDragStartHex,
  onDragOverHex,
  onDropOnHex,
  onClickHex,
  onCycleStar,
  onUnequipItem,
  onHoverHex,
  onRightClick,
  onRemove,
}: HexCellProps) {
  const unit = placed ? index.unitsById.get(placed.unitId) : null;
  const ghostUnit = !unit && ghost ? index.unitsById.get(ghost.unitId) : null;
  const star = placed?.star ?? 1;
  const isUnlockOpen = unlockInfo && (unlockInfo.status === 'ready' || unlockInfo.status === 'unlocked');
  const borderBg = unit
    ? COST_FILL[unit.cost] ?? COST_FILL[1]
    : isArmedTarget || isSelected
      ? 'oklch(0.76 0.145 72)'
      : ghostUnit
        ? 'oklch(0.55 0.08 72 / 0.55)'
        : 'oklch(0.285 0.012 255)';

  return (
    <div
      style={{ width: 'var(--hex-w)', height: 'var(--hex-h)' }}
      className="hex-slot relative shrink-0 overflow-visible cursor-pointer group"
      draggable={Boolean(unit)}
      onDragStart={unit ? (e) => onDragStartHex(e, row, col) : undefined}
      onDragOver={onDragOverHex}
      onDrop={(e) => onDropOnHex(e, row, col)}
      onClick={(e) => onClickHex(e, row, col)}
      onMouseEnter={() => onHoverHex?.(unit ? { row, col } : null)}
      onMouseLeave={() => onHoverHex?.(null)}
      onContextMenu={(e) => {
        if (unit) {
          e.preventDefault();
          if (onRightClick) onRightClick(row, col);
          else onRemove(row, col);
        }
      }}
      title={
        unit
          ? `${lang === 'vi' ? unit.viName : unit.displayName} ${star}★ (${unit.cost}g · R${unit.stats.range})`
          : ghostUnit
            ? `Ghost: ${lang === 'vi' ? ghostUnit.viName : ghostUnit.displayName}`
            : `r${row}c${col}`
      }
    >
      {/* Inner clipped portrait + cost border ONLY */}
      <div
        style={{ background: borderBg }}
        className="hex-portrait-clip w-full h-full hex-clip flex items-center justify-center transition-colors duration-150"
      >
        <div className="w-[calc(100%-4px)] h-[calc(100%-4px)] hex-clip bg-canvas relative flex items-center justify-center overflow-hidden">
          {unit && (
            <img
              src={unit.icon}
              alt={unit.displayName}
              decoding="async"
              className={`w-full h-full object-cover pointer-events-none ${isSelected ? 'brightness-110' : ''}`}
            />
          )}
          {ghostUnit && (
            <img
              src={ghostUnit.icon}
              alt={ghostUnit.displayName}
              decoding="async"
              className="w-full h-full object-cover opacity-30 pointer-events-none"
            />
          )}
        </div>
      </div>

      {/* Unclipped Top-Center Star Badge (1-click cycle!) */}
      {unit && (
        <button
          type="button"
          data-star-badge={`${row},${col}`}
          onClick={(e) => {
            e.stopPropagation();
            onCycleStar(row, col);
          }}
          title={lang === 'vi' ? 'Bấm để nâng cấp sao' : 'Click to cycle star level'}
          style={{ color: STAR_COLOR[star] ?? STAR_COLOR[1] }}
          className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 px-1.5 py-[1px] rounded bg-canvas/95 border border-border-strong font-mono text-[12px] sm:text-[13px] leading-none tracking-tight whitespace-nowrap hover:border-amber-accent cursor-pointer"
        >
          {'★'.repeat(star)}
        </button>
      )}

      {warning && (
        <span
          title={lang === 'vi' ? warning.msgVi : warning.msgEn}
          className="absolute top-[28%] left-[6%] z-20 w-2.5 h-2.5 rounded-full bg-warn border border-canvas pointer-events-none"
        />
      )}

      {/* Unclipped Top-Right Unlock / Catalyst Indicator (never overlaps stars or items) */}
      {unit && unlockInfo && (
        <span
          data-unlock-badge={unlockInfo.status}
          title={
            unlockInfo.progressLabel
              ? `${lang === 'vi' ? 'Mở khóa' : 'Unlock'}: ${unlockInfo.progressLabel}`
              : (lang === 'vi' ? 'Tướng Mở Khóa' : 'Unlockable unit')
          }
          className={`absolute -top-1 -right-1 z-20 w-4 h-4 rounded-full border border-canvas flex items-center justify-center pointer-events-none ${
            isUnlockOpen ? 'bg-ok text-canvas' : 'bg-amber-accent text-canvas'
          }`}
        >
          {isUnlockOpen ? (
            <LockOpen className="w-2.5 h-2.5" strokeWidth={2.5} />
          ) : (
            <Lock className="w-2.5 h-2.5" strokeWidth={2.5} />
          )}
        </span>
      )}
      {unit && !unlockInfo && catalystInfo?.hasLockedTarget && (
        <span
          data-catalyst-dot="true"
          title={lang === 'vi' ? 'Tướng mồi mở khóa' : 'Unlock catalyst'}
          className="absolute -top-0.5 -right-0.5 z-20 w-2.5 h-2.5 rounded-full bg-[#38bdf8] border border-canvas pointer-events-none"
        />
      )}

      {unit && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove(row, col);
          }}
          aria-label={`Remove ${unit.displayName}`}
          className="opacity-0 group-hover:opacity-100 absolute top-[10%] left-[10%] z-20 w-5 h-5 rounded-full bg-canvas border border-border-strong text-ink flex items-center justify-center hover:text-danger transition-opacity duration-100 cursor-pointer"
        >
          <X className="w-3 h-3" strokeWidth={2} />
        </button>
      )}

      {/* Unclipped Bottom-Center Large Equipped Item Dock */}
      {placed && placed.itemIds.length > 0 && (
        <div
          data-item-dock={`${row},${col}`}
          className="absolute -bottom-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-0.5"
        >
          {placed.itemIds.map((iid, idx) => {
            const it = index.itemsById.get(iid);
            if (!it) return null;
            const frameCls =
              it.tier === 'radiant'
                ? 'border-amber-accent'
                : it.tier === 'artifact'
                  ? 'border-[#2dd4bf]'
                  : 'border-border-strong';
            return (
              <div
                key={`${iid}-${idx}`}
                className="relative group/item"
                onClick={(e) => e.stopPropagation()}
              >
                <img
                  src={it.icon}
                  alt={it.name}
                  draggable
                  data-equipped-item={`${row},${col}:${idx}`}
                  onDragStart={(e) => {
                    e.stopPropagation();
                    const payload: ItemMovePayload = {
                      fromKind: 'board',
                      row,
                      col,
                      itemIdx: idx,
                      itemId: iid,
                    };
                    e.dataTransfer.setData('hexline/item-move', JSON.stringify(payload));
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onUnequipItem(row, col, idx);
                  }}
                  title={`${lang === 'vi' ? it.viName : it.name} · ${it.stats.join(', ')} (${lang === 'vi' ? 'chuột phải tháo' : 'right-click remove'})`}
                  decoding="async"
                  className={`shrink-0 w-5 h-5 min-w-[20px] min-h-[20px] xl:w-6 xl:h-6 xl:min-w-[24px] xl:min-h-[24px] 2xl:w-7 2xl:h-7 2xl:min-w-[28px] 2xl:min-h-[28px] rounded-[3px] border-[1.5px] bg-canvas object-cover cursor-grab active:cursor-grabbing ${frameCls}`}
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUnequipItem(row, col, idx);
                  }}
                  aria-label={`Unequip ${it.name}`}
                  className="opacity-0 group-hover/item:opacity-100 absolute -top-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-danger text-canvas flex items-center justify-center cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" strokeWidth={2.5} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});

export function HexBoard({
  units,
  ghostSlots,
  warnings,
  augments,
  augClassMap,
  vn2Snapshot,
  unlockByUnitId,
  catalystsByUnitId,
  index,
  lang,
  armedItemId,
  armedConsumable,
  dismissEpoch = 0,
  onCancelArm,
  onDropUnit,
  onQuickAddUnit,
  onToggleUnlocked,
  onHoverHex,
  onRightClickHex,
  onEquipShelfComponent,
  onMoveHex,
  onMoveBenchToHex,
  onMoveEquippedItem,
  onRemoveHex,
  onSetStar,
  onEquipItem,
  onUnequipItem,
  onToggleRadiant,
  onReforgeUnitItem,
  onApplyConsumableToHex,
  onTransferItems,
  onApplyPreset,
  onInspectInCodex,
  onApplyStage,
  stageNum,
}: HexBoardProps) {
  const [selectedCoord, setSelectedCoord] = useState<{ row: number; col: number } | null>(null);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const [transferMode, setTransferMode] = useState(false);
  const [reforgeIdx, setReforgeIdx] = useState<number | null>(null);

  useEffect(() => {
    setSelectedCoord(null);
    setTransferMode(false);
    setReforgeIdx(null);
  }, [dismissEpoch]);

  const unitMap = new Map<string, HexUnit>();
  for (const u of units) unitMap.set(`${u.row},${u.col}`, u);
  const ghostMap = new Map<string, PlaybookUnitSlot>();
  for (const g of ghostSlots) ghostMap.set(`${g.row},${g.col}`, g);
  const warnMap = new Map<string, PositioningWarning>();
  for (const w of warnings) warnMap.set(`${w.row},${w.col}`, w);

  const handleDragStartHex = (e: React.DragEvent, row: number, col: number) => {
    setSelectedCoord(null);
    setTransferMode(false);
    setReforgeIdx(null);
    e.dataTransfer.setData('application/x-hex-move', `${row},${col}`);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOverHex = (e: React.DragEvent) => e.preventDefault();

  const handleDropOnHex = (e: React.DragEvent, row: number, col: number) => {
    e.preventDefault();
    const shelfRaw = e.dataTransfer.getData('application/x-tft-shelf-component');
    if (shelfRaw && onEquipShelfComponent) {
      try {
        const p = JSON.parse(shelfRaw) as { compId: string; shelfIdx: number };
        onEquipShelfComponent(row, col, p.compId, p.shelfIdx);
        return;
      } catch {
        // ignore
      }
    }
    const itemMoveRaw = e.dataTransfer.getData('hexline/item-move');
    if (itemMoveRaw) {
      try {
        const payload = JSON.parse(itemMoveRaw) as ItemMovePayload;
        onMoveEquippedItem(payload, row, col);
        return;
      } catch {
        // ignore
      }
    }
    const consumable = e.dataTransfer.getData('application/x-tft-consumable') as ConsumableKind | '';
    if (consumable && consumable !== 'anvil') {
      onApplyConsumableToHex(consumable, row, col);
      return;
    }
    const benchRaw = e.dataTransfer.getData('application/x-bench-move');
    if (benchRaw !== '' && onMoveBenchToHex) {
      onMoveBenchToHex(Number(benchRaw), row, col);
      return;
    }
    const moveRaw = e.dataTransfer.getData('application/x-hex-move');
    if (moveRaw) {
      const [fr, fc] = moveRaw.split(',').map(Number);
      onMoveHex(fr, fc, row, col);
      return;
    }
    const unitId = e.dataTransfer.getData('application/x-tft-unit');
    if (unitId) {
      onDropUnit(unitId, row, col);
      return;
    }
    const itemId = e.dataTransfer.getData('application/x-tft-item');
    if (itemId) onEquipItem(row, col, itemId);
  };

  const handleCycleStar = (row: number, col: number) => {
    const placed = unitMap.get(`${row},${col}`);
    if (!placed) return;
    const meta = index.unitsById.get(placed.unitId);
    const maxStar = meta && meta.cost <= 2 ? 4 : 3;
    const cur = placed.star ?? 1;
    const next = (cur >= maxStar ? 1 : cur + 1) as 1 | 2 | 3 | 4;
    onSetStar(row, col, next);
  };

  const handleClickHex = (e: React.MouseEvent, row: number, col: number) => {
    const key = `${row},${col}`;
    const placed = unitMap.get(key);
    const ghost = ghostMap.get(key);

    if (e.shiftKey && placed) {
      handleCycleStar(row, col);
      return;
    }
    if (armedConsumable && armedConsumable !== 'anvil' && placed) {
      if (armedConsumable === 'reforger') {
        setAnchorRect((e.currentTarget as HTMLElement).getBoundingClientRect());
        setSelectedCoord({ row, col });
        setReforgeIdx(placed.itemIds.length > 0 ? 0 : null);
        onCancelArm();
        return;
      }
      onApplyConsumableToHex(armedConsumable, row, col);
      return;
    }
    if (armedItemId && placed) {
      onEquipItem(row, col, armedItemId);
      return;
    }
    if (!placed && ghost) {
      onDropUnit(ghost.unitId, row, col);
      return;
    }
    if (!placed) {
      setSelectedCoord(null);
      setTransferMode(false);
      return;
    }
    if (selectedCoord && selectedCoord.row === row && selectedCoord.col === col) {
      setSelectedCoord(null);
      setTransferMode(false);
    } else {
      setAnchorRect((e.currentTarget as HTMLElement).getBoundingClientRect());
      setSelectedCoord({ row, col });
      setTransferMode(false);
      setReforgeIdx(null);
    }
  };

  const selectedPlaced = selectedCoord ? unitMap.get(`${selectedCoord.row},${selectedCoord.col}`) : null;
  const selectedUnit = selectedPlaced ? index.unitsById.get(selectedPlaced.unitId) : null;
  const recItemIds = selectedUnit ? getRecommendedItemsForUnit(selectedUnit) : [];
  const vn2UnitStats = selectedUnit ? vn2Snapshot?.unit_item_stats[selectedUnit.id] ?? null : null;
  const transferTargets = selectedCoord
    ? units.filter((u) => !(u.row === selectedCoord.row && u.col === selectedCoord.col))
    : [];
  const starOptions: Array<1 | 2 | 3 | 4> = selectedUnit && selectedUnit.cost <= 2 ? [1, 2, 3, 4] : [1, 2, 3];

  return (
    <div className="flex flex-col items-center justify-center gap-1.5 contain-box w-full flex-1 min-h-0">
      {(armedItemId || armedConsumable) && (
        <div className="flex items-center gap-2 px-2.5 py-1 rounded border border-amber-border bg-amber-soft ui-text-xs text-amber-accent">
          <span>
            {armedConsumable
              ? (lang === 'vi'
                  ? `Chọn tướng để dùng ${CONSUMABLES_META.find((c) => c.id === armedConsumable)?.nameVi ?? armedConsumable}`
                  : `Click a unit to use ${CONSUMABLES_META.find((c) => c.id === armedConsumable)?.nameEn ?? armedConsumable}`)
              : (lang === 'vi'
                  ? `Chọn tướng để gắn ${index.itemsById.get(armedItemId!)?.viName ?? armedItemId}`
                  : `Click a unit to equip ${index.itemsById.get(armedItemId!)?.name ?? armedItemId}`)}
          </span>
          <button type="button" onClick={onCancelArm} className="hover:text-ink cursor-pointer">
            <X className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        </div>
      )}

      {/* Fluid container-query 4x7 Hex Grid with unclipped overlays */}
      <div className="hex-board-container flex justify-center py-2">
        <div className="hex-board-grid inline-flex flex-col px-1">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className={`hex-row ${row % 2 === 1 ? 'hex-row-odd' : ''}`}>
              {[0, 1, 2, 3, 4, 5, 6].map((col) => {
                const k = `${row},${col}`;
                const placed = unitMap.get(k) ?? null;
                return (
                  <HexCell
                    key={k}
                    row={row}
                    col={col}
                    placed={placed}
                    ghost={ghostMap.get(k) ?? null}
                    warning={warnMap.get(k) ?? null}
                    unlockInfo={placed ? unlockByUnitId.get(placed.unitId) ?? null : null}
                    catalystInfo={placed ? catalystsByUnitId.get(placed.unitId) ?? null : null}
                    index={index}
                    lang={lang}
                    isArmedTarget={Boolean((armedItemId || (armedConsumable && armedConsumable !== 'anvil')) && placed)}
                    isSelected={Boolean(selectedCoord && selectedCoord.row === row && selectedCoord.col === col)}
                    onDragStartHex={handleDragStartHex}
                    onDragOverHex={handleDragOverHex}
                    onDropOnHex={handleDropOnHex}
                    onClickHex={handleClickHex}
                    onCycleStar={handleCycleStar}
                    onUnequipItem={onUnequipItem}
                    onHoverHex={onHoverHex}
                    onRightClick={onRightClickHex}
                    onRemove={(r, c) => {
                      if (selectedCoord && selectedCoord.row === r && selectedCoord.col === c) {
                        setSelectedCoord(null);
                      }
                      onRemoveHex(r, c);
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* 6 One-Click Positioning Presets + Apply Stage */}
      <div className="flex flex-wrap items-center justify-center gap-1 pt-0.5">
        {POSITIONING_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={units.length === 0}
            onClick={() => onApplyPreset(p.id)}
            className="ui-btn font-mono px-2.5 rounded border border-border bg-canvas text-ink-secondary hover:text-amber-accent hover:border-amber-border disabled:opacity-40 cursor-pointer"
          >
            {lang === 'vi' ? p.vi : p.en}
          </button>
        ))}
        {ghostSlots.length > 0 && onApplyStage && (
          <button
            type="button"
            onClick={onApplyStage}
            className="ui-btn px-2.5 rounded border border-amber-border bg-amber-soft text-amber-accent font-mono hover:bg-elevated cursor-pointer"
          >
            {lang === 'vi' ? `Áp Dụng Vòng ${stageNum ?? ''}` : `Apply Stage ${stageNum ?? ''}`}
          </button>
        )}
      </div>

      {warnings.length > 0 && (
        <div className="ui-text-xs text-warn font-mono text-center">
          {lang === 'vi' ? warnings[0].msgVi : warnings[0].msgEn}
          {warnings.length > 1 ? ` (+${warnings.length - 1})` : ''}
        </div>
      )}

      {/* Portal-Safe Champion Popover (click-outside + Esc + toggle) */}
      <Popover
        open={Boolean(selectedPlaced && selectedUnit && selectedCoord)}
        onClose={() => {
          setSelectedCoord(null);
          setTransferMode(false);
          setReforgeIdx(null);
        }}
        anchorRect={anchorRect}
        width={460}
        maxHeight={540}
        align="center"
        zIndex={85}
        data-champion-popover="true"
        className="p-3 space-y-2 ui-text-xs"
      >
        {selectedPlaced && selectedUnit && selectedCoord && (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={selectedUnit.icon}
                  alt={selectedUnit.displayName}
                  decoding="async"
                  className="w-9 h-9 rounded border border-border object-cover"
                />
                <div className="min-w-0">
                  <span className="font-semibold text-ink text-sm truncate block">
                    {lang === 'vi' ? selectedUnit.viName : selectedUnit.displayName}
                  </span>
                  <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                    {selectedUnit.cost}g · {selectedUnit.role} · R{selectedUnit.stats.range} · {lang === 'vi' ? 'Bán' : 'Sell'} {sellUnitGold(selectedUnit.cost, selectedPlaced.star ?? 1)}g
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCoord(null);
                    onInspectInCodex(selectedUnit.displayName);
                  }}
                  className="ui-btn gap-1 font-mono px-2 rounded border border-border bg-canvas text-ink-secondary hover:text-amber-accent cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Codex</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCoord(null)}
                  aria-label="Close popover"
                  className="p-1.5 rounded text-ink-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {/* Star-Up selector */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono uppercase text-ink-muted w-14 shrink-0">
                {lang === 'vi' ? 'Cấp sao' : 'Star'}
              </span>
              <div className="inline-flex rounded border border-border bg-canvas p-0.5">
                {starOptions.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onSetStar(selectedCoord.row, selectedCoord.col, st)}
                    className={`font-mono px-2.5 py-1 rounded cursor-pointer ${
                      (selectedPlaced.star ?? 1) === st
                        ? 'bg-amber-soft text-amber-accent font-semibold'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {st}★
                  </button>
                ))}
              </div>
              {selectedUnit.abilityScaling[0] && (
                <span className="font-mono text-amber-accent tabular-nums">
                  {selectedUnit.abilityScaling[0].label}: {selectedUnit.abilityScaling[0].values}
                </span>
              )}
            </div>

            {/* Effective stats breakdown */}
            {(() => {
              const eff = computeUnitEffectiveStats(
                selectedUnit,
                selectedPlaced.star ?? 1,
                selectedPlaced.itemIds,
                augments,
                index,
                augClassMap,
              );
              return (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 px-2 py-1 rounded bg-canvas border border-border/70 font-mono tabular-nums text-ink-secondary">
                  <span className="text-ink-muted">{lang === 'vi' ? 'Gốc+Đồ+Lõi:' : 'Eff:'}</span>
                  <span>HP {eff.total.hp ?? 'Special'}</span>
                  <span>AD {eff.total.ad}</span>
                  <span>AP {eff.total.ap}</span>
                  <span>AS {eff.total.as}</span>
                  <span>ARM {eff.total.armor}</span>
                  <span>MR {eff.total.mr}</span>
                </div>
              );
            })()}

            {/* Equipped items with 1-click Radiant & Reforge */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono uppercase text-ink-muted w-14 shrink-0">
                {lang === 'vi' ? 'Đang cầm' : 'Equipped'}
              </span>
              {selectedPlaced.itemIds.length === 0 ? (
                <span className="text-ink-muted">{lang === 'vi' ? 'Trống' : 'None'}</span>
              ) : (
                selectedPlaced.itemIds.map((iid, idx) => {
                  const it = index.itemsById.get(iid);
                  if (!it) return null;
                  const canRad = index.standardToRadiantMap.has(iid) || index.radiantToStandardMap.has(iid);
                  const isRad = it.tier === 'radiant';
                  return (
                    <div key={`${iid}-${idx}`} className="inline-flex items-center gap-0.5 rounded border border-border-strong bg-canvas p-0.5">
                      <button
                        type="button"
                        onClick={() => onUnequipItem(selectedCoord.row, selectedCoord.col, idx)}
                        title={lang === 'vi' ? 'Bấm để tháo' : 'Click to remove'}
                        className="inline-flex items-center gap-1 pr-1 pl-0.5 cursor-pointer"
                      >
                        <img src={it.icon} alt={it.name} decoding="async" className="w-5 h-5 rounded-sm object-cover" />
                        <span className="text-ink truncate max-w-[96px]">{lang === 'vi' ? it.viName : it.name}</span>
                      </button>
                      {canRad && (
                        <button
                          type="button"
                          onClick={() => onToggleRadiant(selectedCoord.row, selectedCoord.col, idx)}
                          title={lang === 'vi' ? (isRad ? 'Hạ về Thường' : 'Nâng Ánh Sáng') : (isRad ? 'Downgrade' : 'Radiant Upgrade')}
                          className={`p-1 rounded cursor-pointer ${
                            isRad ? 'bg-amber-soft text-amber-accent' : 'text-ink-muted hover:text-amber-accent'
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setReforgeIdx(reforgeIdx === idx ? null : idx)}
                        title={lang === 'vi' ? 'Búa Rèn' : 'Reforge item'}
                        className="p-1 rounded text-ink-muted hover:text-ink cursor-pointer"
                      >
                        <Dices className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {reforgeIdx !== null && selectedPlaced.itemIds[reforgeIdx] && (() => {
              const curItemId = selectedPlaced.itemIds[reforgeIdx];
              const otherItems = selectedPlaced.itemIds.filter((_, i) => i !== reforgeIdx);
              const cands = getReforgeCandidates(curItemId, index, selectedUnit, otherItems).slice(0, 14);
              return (
                <div className="rounded border border-amber-border/55 bg-canvas p-2 space-y-1.5">
                  <div className="flex items-center justify-between font-mono">
                    <span className="text-amber-accent">
                      {lang === 'vi' ? 'Búa Rèn:' : 'Reforge:'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onReforgeUnitItem(selectedCoord.row, selectedCoord.col, reforgeIdx, null);
                          setReforgeIdx(null);
                        }}
                        className="px-2 py-0.5 rounded border border-amber-border bg-amber-soft text-amber-accent cursor-pointer"
                      >
                        {lang === 'vi' ? 'Ngẫu nhiên' : 'Random'}
                      </button>
                      <button type="button" onClick={() => setReforgeIdx(null)} className="text-ink-muted cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                    {cands.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={lang === 'vi' ? c.viName : c.name}
                        onClick={() => {
                          onReforgeUnitItem(selectedCoord.row, selectedCoord.col, reforgeIdx, c.id);
                          setReforgeIdx(null);
                        }}
                        className="p-0.5 rounded border border-border bg-surface hover:border-amber-accent cursor-pointer"
                      >
                        <img src={c.icon} alt={c.name} decoding="async" className="w-6 h-6 rounded-sm object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Real VN2+KR Challenger Top Items & Item Trios */}
            {vn2UnitStats && vn2UnitStats.top_items.length > 0 && (
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-ok shrink-0">
                    VN2+KR · n={vn2UnitStats.sample_size}
                  </span>
                  {vn2UnitStats.top_items.slice(0, 3).map((ti) => {
                    const it = index.itemsById.get(ti.item_id);
                    if (!it) return null;
                    return (
                      <button
                        key={ti.item_id}
                        type="button"
                        disabled={selectedPlaced.itemIds.length >= 3}
                        onClick={() => onEquipItem(selectedCoord.row, selectedCoord.col, ti.item_id)}
                        className="inline-flex items-center gap-1 pr-1.5 pl-0.5 py-0.5 rounded border border-ok/35 bg-ok-soft/30 hover:border-ok disabled:opacity-40 cursor-pointer"
                      >
                        <img src={it.icon} alt={it.name} decoding="async" className="w-4 h-4 rounded-sm object-cover" />
                        <span className="text-ink">{Math.round(ti.pick_rate * 100)}%</span>
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const trios = vn2Snapshot?.unit_item_trios?.[selectedUnit.id] ?? [];
                  if (trios.length === 0) return null;
                  return (
                    <div className="space-y-1 pt-0.5" data-challenger-trios="true">
                      {trios.slice(0, 2).map((trio, tIdx) => (
                        <button
                          key={tIdx}
                          type="button"
                          onClick={() => {
                            trio.items.forEach((iid) => onEquipItem(selectedCoord.row, selectedCoord.col, iid));
                          }}
                          className="w-full flex items-center justify-between gap-2 px-1.5 py-1 rounded border border-ok/30 bg-canvas hover:border-ok cursor-pointer"
                        >
                          <div className="flex items-center gap-1">
                            {trio.items.map((iid, k) => {
                              const it = index.itemsById.get(iid);
                              return it ? (
                                <img key={`${iid}-${k}`} src={it.icon} alt={it.name} title={lang === 'vi' ? it.viName : it.name} decoding="async" className="w-5 h-5 rounded-sm border border-border object-cover" />
                              ) : null;
                            })}
                          </div>
                          <span className="font-mono text-[10.5px] text-ok tabular-nums whitespace-nowrap">
                            n={trio.count} · #{trio.avg_placement} · T4 {Math.round(trio.top4_rate * 100)}%
                          </span>
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* 3 Recommended BIS Items */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono uppercase text-ink-muted w-14 shrink-0">BIS</span>
              {recItemIds.map((rid) => {
                const it = index.itemsById.get(rid);
                return it ? (
                  <button
                    key={rid}
                    type="button"
                    disabled={selectedPlaced.itemIds.length >= 3}
                    onClick={() => onEquipItem(selectedCoord.row, selectedCoord.col, rid)}
                    className="inline-flex items-center gap-1 pr-2 pl-0.5 py-0.5 rounded border border-border bg-canvas hover:border-amber-border disabled:opacity-40 cursor-pointer"
                  >
                    <img src={it.icon} alt={it.name} decoding="async" className="w-5 h-5 rounded-sm object-cover" />
                    <span className="text-ink-secondary">{lang === 'vi' ? it.viName : it.name}</span>
                  </button>
                ) : null;
              })}
            </div>

            {/* Unlock Status Box (for 32 unlockables & 6 catalysts) */}
            {(() => {
              const uInfo = unlockByUnitId.get(selectedUnit.id);
              const cInfo = catalystsByUnitId.get(selectedUnit.id);
              if (!uInfo && !cInfo) return null;
              return (
                <div className="rounded border border-amber-border/50 bg-canvas p-2 space-y-1.5">
                  {uInfo && (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-mono">
                          {uInfo.status === 'ready' || uInfo.status === 'unlocked' ? (
                            <LockOpen className="w-3.5 h-3.5 text-ok shrink-0" strokeWidth={2} />
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-amber-accent shrink-0" strokeWidth={2} />
                          )}
                          <span className={uInfo.status === 'ready' || uInfo.status === 'unlocked' ? 'text-ok font-semibold' : 'text-amber-accent font-semibold'}>
                            {uInfo.reqLevel ? `${lang === 'vi' ? 'Cấp' : 'Lvl'} ${uInfo.reqLevel}+ · ` : ''}
                            {uInfo.progressLabel ?? (lang === 'vi' ? 'Theo dõi trận' : 'Quest')}
                          </span>
                        </div>
                        {onToggleUnlocked && (
                          <button
                            type="button"
                            data-toggle-unlock={selectedUnit.id}
                            onClick={() => onToggleUnlocked(selectedUnit.id)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono cursor-pointer ${
                              uInfo.isManual
                                ? 'border-ok/50 bg-ok-soft text-ok font-semibold'
                                : 'border-border bg-surface text-ink-secondary hover:border-ok hover:text-ok'
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3" strokeWidth={2} />
                            <span>{lang === 'vi' ? 'Đã mở khóa' : 'Unlocked'}</span>
                          </button>
                        )}
                      </div>
                      <p className="text-ink-secondary leading-snug">
                        {lang === 'vi' ? uInfo.questVi : uInfo.questText}
                      </p>
                      {uInfo.missingCatalystIds.length > 0 && onQuickAddUnit && (
                        <div className="flex flex-wrap gap-1">
                          {uInfo.missingCatalystIds.map((cid) => {
                            const cat = index.unitsById.get(cid);
                            return cat ? (
                              <button
                                key={cid}
                                type="button"
                                onClick={() => onQuickAddUnit(cid)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#38bdf8]/50 bg-[#38bdf8]/10 text-[#7dd3fc] font-mono cursor-pointer hover:bg-[#38bdf8]/20"
                              >
                                <Plus className="w-3 h-3" strokeWidth={2} />
                                <span>{lang === 'vi' ? `Thêm mồi: ${cat.viName}` : `Add catalyst: ${cat.displayName}`}</span>
                              </button>
                            ) : null;
                          })}
                        </div>
                      )}
                    </>
                  )}
                  {cInfo && (
                    <div className="space-y-1">
                      <div className="font-mono text-[11px] text-[#7dd3fc] font-semibold">
                        {lang === 'vi' ? 'Tướng mồi mở khóa:' : 'Catalyst unlocks:'}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {cInfo.targets.map((t) => (
                          <span
                            key={t.unit.id}
                            className={`px-1.5 py-0.5 rounded border font-mono text-[11px] ${
                              t.status === 'ready' || t.status === 'unlocked'
                                ? 'border-ok/40 bg-ok-soft text-ok'
                                : 'border-amber-border/50 bg-amber-soft/50 text-amber-accent'
                            }`}
                          >
                            {lang === 'vi' ? t.unit.viName : t.unit.displayName} ({t.status === 'unlocked' ? '✓' : t.progressLabel ?? 'locked'})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Transfer Items */}
            {selectedPlaced.itemIds.length > 0 && transferTargets.length > 0 && (
              <div className="pt-1.5 border-t border-border/70">
                {!transferMode ? (
                  <button
                    type="button"
                    onClick={() => setTransferMode(true)}
                    className="inline-flex items-center gap-1.5 font-mono text-amber-accent hover:underline cursor-pointer"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{lang === 'vi' ? 'Chuyển đồ sang tướng khác' : 'Transfer items'}</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-1">
                    {transferTargets.map((t) => {
                      const tu = index.unitsById.get(t.unitId);
                      return tu ? (
                        <button
                          key={`${t.row}-${t.col}`}
                          type="button"
                          onClick={() => {
                            onTransferItems(selectedCoord.row, selectedCoord.col, t.row, t.col);
                            setSelectedCoord({ row: t.row, col: t.col });
                            setTransferMode(false);
                          }}
                          className="inline-flex items-center gap-1 pr-1.5 pl-0.5 py-0.5 rounded border border-amber-border/60 bg-canvas hover:bg-amber-soft cursor-pointer"
                        >
                          <img src={tu.icon} alt={tu.displayName} decoding="async" className="w-4 h-4 rounded-sm object-cover" />
                          <span className="text-ink">{lang === 'vi' ? tu.viName : tu.displayName}</span>
                        </button>
                      ) : null;
                    })}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </Popover>
    </div>
  );
}
