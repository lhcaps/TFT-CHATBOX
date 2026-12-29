import React, { memo, useState } from 'react';
import { ArrowRightLeft, BookOpen, Dices, Sparkles, X } from 'lucide-react';
import type { UiLang } from '../api/types';
import { computeUnitEffectiveStats, type ClassifiedAugment } from '../builder/augmentClassifier';
import { sellUnitGold } from '../builder/benchEngine';
import type { BuilderIndex, HexUnit, PositioningWarning } from '../builder/boardRules';
import {
  CONSUMABLES_META,
  getReforgeCandidates,
  type ConsumableKind,
} from '../builder/consumablesEngine';
import {
  POSITIONING_PRESETS,
  type PositioningPresetId,
} from '../builder/positioningEngine';
import { getRecommendedItemsForUnit, type PlaybookUnitSlot } from '../builder/set19Playbooks';

interface HexBoardProps {
  units: HexUnit[];
  ghostSlots: PlaybookUnitSlot[];
  warnings: PositioningWarning[];
  augments: string[];
  augClassMap: Map<string, ClassifiedAugment>;
  index: BuilderIndex;
  lang: UiLang;
  armedItemId: string | null;
  armedConsumable: ConsumableKind | null;
  onCancelArm: () => void;
  onDropUnit: (unitId: string, row: number, col: number) => void;
  onMoveHex: (fromRow: number, fromCol: number, toRow: number, toCol: number) => void;
  onMoveBenchToHex?: (benchIdx: number, row: number, col: number) => void;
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
  1: 'oklch(0.42 0.012 255)',
  2: 'oklch(0.54 0.105 158)',
  3: 'oklch(0.54 0.105 240)',
  4: 'oklch(0.54 0.12 325)',
  5: 'oklch(0.70 0.14 72)',
  7: 'oklch(0.78 0.145 72)',
};

const STAR_COLOR: Record<number, string> = {
  1: 'text-ink-muted',
  2: 'text-[oklch(0.80_0.06_240)]',
  3: 'text-amber-accent',
  4: 'text-[oklch(0.84_0.095_315)]',
};

interface HexCellProps {
  row: number;
  col: number;
  placed: HexUnit | null;
  ghost: PlaybookUnitSlot | null;
  warning: PositioningWarning | null;
  index: BuilderIndex;
  lang: UiLang;
  isArmedTarget: boolean;
  isSelected: boolean;
  onDragStartHex: (e: React.DragEvent, row: number, col: number) => void;
  onDragOverHex: (e: React.DragEvent) => void;
  onDropOnHex: (e: React.DragEvent, row: number, col: number) => void;
  onClickHex: (e: React.MouseEvent, row: number, col: number) => void;
  onRemove: (row: number, col: number) => void;
}

const HexCell = memo(function HexCell({
  row,
  col,
  placed,
  ghost,
  warning,
  index,
  lang,
  isArmedTarget,
  isSelected,
  onDragStartHex,
  onDragOverHex,
  onDropOnHex,
  onClickHex,
  onRemove,
}: HexCellProps) {
  const unit = placed ? index.unitsById.get(placed.unitId) : null;
  const ghostUnit = !unit && ghost ? index.unitsById.get(ghost.unitId) : null;
  const star = placed?.star ?? 1;
  const borderBg = unit
    ? COST_FILL[unit.cost] ?? COST_FILL[1]
    : isArmedTarget || isSelected
      ? 'oklch(0.76 0.145 72)'
      : ghostUnit
        ? 'oklch(0.55 0.08 72 / 0.55)'
        : 'oklch(0.285 0.012 255)';

  return (
    <div
      style={{ width: 'var(--hex-w)', height: 'var(--hex-h)', background: borderBg }}
      className="relative shrink-0 hex-clip flex items-center justify-center transition-colors duration-150 cursor-pointer group"
      draggable={Boolean(unit)}
      onDragStart={unit ? (e) => onDragStartHex(e, row, col) : undefined}
      onDragOver={onDragOverHex}
      onDrop={(e) => onDropOnHex(e, row, col)}
      onClick={(e) => onClickHex(e, row, col)}
      onContextMenu={(e) => {
        if (unit) {
          e.preventDefault();
          onRemove(row, col);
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
      <div className="w-[calc(100%-3px)] h-[calc(100%-3px)] hex-clip bg-canvas relative flex items-center justify-center overflow-hidden">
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

      {/* Single-node star pip along top edge */}
      {unit && star >= 1 && (
        <span
          className={`absolute top-[7%] left-1/2 -translate-x-1/2 text-[9px] leading-none font-mono tracking-tighter pointer-events-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)] ${STAR_COLOR[star] ?? STAR_COLOR[1]}`}
        >
          {'★'.repeat(star)}
        </span>
      )}

      {warning && (
        <span
          title={lang === 'vi' ? warning.msgVi : warning.msgEn}
          className="absolute top-[16%] right-[19%] w-2 h-2 rounded-full bg-warn border border-canvas pointer-events-none"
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
          className="opacity-0 group-hover:opacity-100 absolute top-[12%] left-[16%] w-4 h-4 rounded-full bg-canvas border border-border-strong text-ink flex items-center justify-center hover:text-danger transition-opacity duration-100 cursor-pointer"
        >
          <X className="w-2.5 h-2.5" strokeWidth={2} />
        </button>
      )}

      {placed && placed.itemIds.length > 0 && (
        <div className="absolute bottom-[9%] left-1/2 -translate-x-1/2 flex items-center gap-[1px] pointer-events-none">
          {placed.itemIds.map((iid, idx) => {
            const it = index.itemsById.get(iid);
            return it ? (
              <img
                key={`${iid}-${idx}`}
                src={it.icon}
                alt={it.name}
                decoding="async"
                className="w-3.5 h-3.5 rounded-[2px] border border-canvas bg-canvas object-cover"
              />
            ) : null;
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
  index,
  lang,
  armedItemId,
  armedConsumable,
  onCancelArm,
  onDropUnit,
  onMoveHex,
  onMoveBenchToHex,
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
  const [transferMode, setTransferMode] = useState(false);
  const [reforgeIdx, setReforgeIdx] = useState<number | null>(null);

  const unitMap = new Map<string, HexUnit>();
  for (const u of units) unitMap.set(`${u.row},${u.col}`, u);
  const ghostMap = new Map<string, PlaybookUnitSlot>();
  for (const g of ghostSlots) ghostMap.set(`${g.row},${g.col}`, g);
  const warnMap = new Map<string, PositioningWarning>();
  for (const w of warnings) warnMap.set(`${w.row},${w.col}`, w);

  const handleDragStartHex = (e: React.DragEvent, row: number, col: number) => {
    e.dataTransfer.setData('application/x-hex-move', `${row},${col}`);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOverHex = (e: React.DragEvent) => e.preventDefault();

  const handleDropOnHex = (e: React.DragEvent, row: number, col: number) => {
    e.preventDefault();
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

  const handleClickHex = (e: React.MouseEvent, row: number, col: number) => {
    const key = `${row},${col}`;
    const placed = unitMap.get(key);
    const ghost = ghostMap.get(key);

    if (e.shiftKey && placed) {
      const cur = placed.star ?? 1;
      const next = (cur >= 3 ? 1 : cur + 1) as 1 | 2 | 3 | 4;
      onSetStar(row, col, next);
      return;
    }
    if (armedConsumable && armedConsumable !== 'anvil' && placed) {
      if (armedConsumable === 'reforger') {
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
      setSelectedCoord({ row, col });
      setTransferMode(false);
    }
  };

  const selectedPlaced = selectedCoord ? unitMap.get(`${selectedCoord.row},${selectedCoord.col}`) : null;
  const selectedUnit = selectedPlaced ? index.unitsById.get(selectedPlaced.unitId) : null;
  const recItemIds = selectedUnit ? getRecommendedItemsForUnit(selectedUnit) : [];
  const transferTargets = selectedCoord
    ? units.filter((u) => !(u.row === selectedCoord.row && u.col === selectedCoord.col))
    : [];
  const starOptions: Array<1 | 2 | 3 | 4> = selectedUnit && selectedUnit.cost <= 2 ? [1, 2, 3, 4] : [1, 2, 3];

  return (
    <div className="flex flex-col items-center gap-2 contain-box w-full">
      {(armedItemId || armedConsumable) && (
        <div className="flex items-center gap-2 px-2.5 py-1 rounded border border-amber-border bg-amber-soft text-[11px] text-amber-accent">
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
            <X className="w-3 h-3" strokeWidth={2} />
          </button>
        </div>
      )}

      {/* Fluid container-query 4x7 Hex Grid */}
      <div className="hex-board-container overflow-x-auto pb-1 flex justify-center">
        <div className="hex-board-grid inline-flex flex-col py-1 px-1">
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
                    index={index}
                    lang={lang}
                    isArmedTarget={Boolean((armedItemId || (armedConsumable && armedConsumable !== 'anvil')) && placed)}
                    isSelected={Boolean(selectedCoord && selectedCoord.row === row && selectedCoord.col === col)}
                    onDragStartHex={handleDragStartHex}
                    onDragOverHex={handleDragOverHex}
                    onDropOnHex={handleDropOnHex}
                    onClickHex={handleClickHex}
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
      <div className="flex flex-wrap items-center justify-center gap-1">
        {POSITIONING_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={units.length === 0}
            onClick={() => onApplyPreset(p.id)}
            className="font-mono text-[10px] px-2 py-0.5 rounded border border-border bg-canvas text-ink-secondary hover:text-amber-accent hover:border-amber-border disabled:opacity-40 cursor-pointer"
          >
            {lang === 'vi' ? p.vi : p.en}
          </button>
        ))}
        {ghostSlots.length > 0 && onApplyStage && (
          <button
            type="button"
            onClick={onApplyStage}
            className="px-2.5 py-0.5 rounded border border-amber-border bg-amber-soft text-amber-accent text-[10.5px] font-mono hover:bg-elevated cursor-pointer"
          >
            {lang === 'vi' ? `Áp Dụng Vòng ${stageNum ?? ''}` : `Apply Stage ${stageNum ?? ''}`}
          </button>
        )}
      </div>

      {warnings.length > 0 && (
        <div className="text-[11px] text-warn font-mono text-center">
          {lang === 'vi' ? warnings[0].msgVi : warnings[0].msgEn}
          {warnings.length > 1 ? ` (+${warnings.length - 1})` : ''}
        </div>
      )}

      {/* Solid-Obsidian unit popover w/ Star-Up, Scaling, Sell Gold, BIS & Transfer Items */}
      {selectedPlaced && selectedUnit && selectedCoord && (
        <div className="w-full max-w-[500px] rounded-lg border border-border-strong bg-elevated p-2.5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={selectedUnit.icon}
                alt={selectedUnit.displayName}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded border border-border object-cover"
              />
              <div className="min-w-0">
                <span className="font-semibold text-ink truncate block">
                  {lang === 'vi' ? selectedUnit.viName : selectedUnit.displayName}
                </span>
                <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                  {selectedUnit.cost}g · {selectedUnit.role} · R{selectedUnit.stats.range} · {lang === 'vi' ? 'Bán' : 'Sell'} {sellUnitGold(selectedUnit.cost, selectedPlaced.star ?? 1)}g
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onInspectInCodex(selectedUnit.displayName)}
                className="inline-flex items-center gap-1 text-[10.5px] font-mono px-2 py-0.5 rounded border border-border bg-canvas text-ink-secondary hover:text-amber-accent cursor-pointer"
              >
                <BookOpen className="w-3 h-3" strokeWidth={1.75} />
                <span>Codex</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedCoord(null)}
                aria-label="Close popover"
                className="p-1 rounded text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {/* Star-Up selector (1★..3★, +4★ for 1g/2g) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] uppercase text-ink-muted w-14 shrink-0">
              {lang === 'vi' ? 'Cấp sao' : 'Star'}
            </span>
            <div className="inline-flex rounded border border-border bg-canvas p-0.5">
              {starOptions.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onSetStar(selectedCoord.row, selectedCoord.col, st)}
                  className={`font-mono text-[10.5px] px-2 py-0.5 rounded cursor-pointer ${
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
              <span className="font-mono text-[10px] text-amber-accent tabular-nums">
                {selectedUnit.abilityScaling[0].label}: {selectedUnit.abilityScaling[0].values}
              </span>
            )}
          </div>

          {/* Effective stats breakdown: Gốc + Đồ + Lõi */}
          {(() => {
            const eff = computeUnitEffectiveStats(
              selectedUnit,
              selectedPlaced.star ?? 1,
              selectedPlaced.itemIds,
              augments,
              index,
              augClassMap,
            );
            const hasBonus =
              eff.fromItems.hp > 0 || eff.fromItems.adPct > 0 || eff.fromItems.ap > 0 ||
              eff.fromAugments.hp > 0 || eff.fromAugments.adPct > 0 || eff.fromAugments.ap > 0;
            return (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 px-2 py-1 rounded bg-canvas border border-border/70 font-mono text-[9.5px] tabular-nums text-ink-secondary">
                <span className="text-ink-muted">{lang === 'vi' ? 'Gốc+Đồ+Lõi:' : 'Eff:'}</span>
                <span>HP {eff.total.hp ?? 'Special'}</span>
                <span>AD {eff.total.ad}</span>
                <span>AP {eff.total.ap}</span>
                <span>AS {eff.total.as}</span>
                <span>ARM {eff.total.armor}</span>
                <span>MR {eff.total.mr}</span>
                {hasBonus && <span className="text-ok">{lang === 'vi' ? '(đã cộng bonus)' : '(+bonus)'}</span>}
              </div>
            );
          })()}

          {/* Equipped items with 1-click Radiant toggle & Reforge */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] uppercase text-ink-muted w-14 shrink-0">
              {lang === 'vi' ? 'Đang cầm' : 'Equipped'}
            </span>
            {selectedPlaced.itemIds.length === 0 ? (
              <span className="text-[11px] text-ink-muted">{lang === 'vi' ? 'Trống' : 'None'}</span>
            ) : (
              selectedPlaced.itemIds.map((iid, idx) => {
                const it = index.itemsById.get(iid);
                if (!it) return null;
                const canRad =
                  index.standardToRadiantMap.has(iid) || index.radiantToStandardMap.has(iid);
                const isRad = it.tier === 'radiant';
                return (
                  <div key={`${iid}-${idx}`} className="inline-flex items-center gap-0.5 rounded border border-border-strong bg-canvas p-0.5">
                    <button
                      type="button"
                      onClick={() => onUnequipItem(selectedCoord.row, selectedCoord.col, idx)}
                      title={lang === 'vi' ? 'Bấm để tháo' : 'Click to remove'}
                      className="inline-flex items-center gap-1 pr-1 pl-0.5 text-[10.5px] cursor-pointer"
                    >
                      <img src={it.icon} alt={it.name} decoding="async" className="w-4 h-4 rounded-sm object-cover" />
                      <span className="text-ink truncate max-w-[88px]">{lang === 'vi' ? it.viName : it.name}</span>
                    </button>
                    {canRad && (
                      <button
                        type="button"
                        onClick={() => onToggleRadiant(selectedCoord.row, selectedCoord.col, idx)}
                        title={lang === 'vi' ? (isRad ? 'Hạ về Thường' : 'Nâng Ánh Sáng') : (isRad ? 'Downgrade' : 'Radiant Upgrade')}
                        className={`p-0.5 rounded cursor-pointer ${
                          isRad ? 'bg-amber-soft text-amber-accent' : 'text-ink-muted hover:text-amber-accent'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" strokeWidth={1.75} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setReforgeIdx(reforgeIdx === idx ? null : idx)}
                      title={lang === 'vi' ? 'Búa Rèn (đổi đồ cùng bậc)' : 'Reforge item'}
                      className="p-0.5 rounded text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <Dices className="w-3 h-3" strokeWidth={1.75} />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Inline Reforge Picker */}
          {reforgeIdx !== null && selectedPlaced.itemIds[reforgeIdx] && (() => {
            const curItemId = selectedPlaced.itemIds[reforgeIdx];
            const cands = getReforgeCandidates(curItemId, index).slice(0, 12);
            return (
              <div className="rounded border border-amber-border/55 bg-canvas p-1.5 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="text-amber-accent">
                    {lang === 'vi' ? 'Búa Rèn: chọn món mới hoặc ngẫu nhiên' : 'Reforge: pick replacement or random'}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onReforgeUnitItem(selectedCoord.row, selectedCoord.col, reforgeIdx, null);
                        setReforgeIdx(null);
                      }}
                      className="px-1.5 py-0.5 rounded border border-amber-border bg-amber-soft text-amber-accent cursor-pointer"
                    >
                      {lang === 'vi' ? 'Ngẫu nhiên' : 'Random'}
                    </button>
                    <button type="button" onClick={() => setReforgeIdx(null)} className="text-ink-muted cursor-pointer">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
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
                      <img src={c.icon} alt={c.name} decoding="async" className="w-5 h-5 rounded-sm object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* 3 Recommended Items */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] uppercase text-ink-muted w-14 shrink-0">
              {lang === 'vi' ? 'Đề xuất' : 'BIS'}
            </span>
            {recItemIds.map((rid) => {
              const it = index.itemsById.get(rid);
              return it ? (
                <button
                  key={rid}
                  type="button"
                  disabled={selectedPlaced.itemIds.length >= 3}
                  onClick={() => onEquipItem(selectedCoord.row, selectedCoord.col, rid)}
                  className="inline-flex items-center gap-1 pr-1.5 pl-0.5 py-0.5 rounded border border-border bg-canvas hover:border-amber-border disabled:opacity-40 text-[11px] cursor-pointer"
                >
                  <img src={it.icon} alt={it.name} referrerPolicy="no-referrer" className="w-4 h-4 rounded-sm object-cover" />
                  <span className="text-ink-secondary">{lang === 'vi' ? it.viName : it.name}</span>
                </button>
              ) : null;
            })}
          </div>

          {/* Transfer Items */}
          {selectedPlaced.itemIds.length > 0 && transferTargets.length > 0 && (
            <div className="pt-1.5 border-t border-border/70">
              {!transferMode ? (
                <button
                  type="button"
                  onClick={() => setTransferMode(true)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-mono text-amber-accent hover:underline cursor-pointer"
                >
                  <ArrowRightLeft className="w-3 h-3" strokeWidth={1.75} />
                  <span>{lang === 'vi' ? 'Chuyển đồ sang tướng khác trên bàn' : 'Transfer items to another unit'}</span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[10px] font-mono text-ink-muted mr-1">
                    {lang === 'vi' ? 'Chọn đích:' : 'Target:'}
                  </span>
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
                        className="inline-flex items-center gap-1 pr-1.5 pl-0.5 py-0.5 rounded border border-amber-border/60 bg-canvas hover:bg-amber-soft text-[11px] cursor-pointer"
                      >
                        <img src={tu.icon} alt={tu.displayName} referrerPolicy="no-referrer" className="w-4 h-4 rounded-sm object-cover" />
                        <span className="text-ink">{lang === 'vi' ? tu.viName : tu.displayName}</span>
                      </button>
                    ) : null;
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
