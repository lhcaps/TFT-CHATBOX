import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Plus, Share2, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import type { UiLang } from '../api/types';
import type { Set19FullData, Set19ItemFull } from '../demo/set19FullLoader';
import {
  STAGE_LABELS,
  buildBuilderIndex,
  canEquipItem,
  checkPositioning,
  computeActiveTraits,
  encodeBoardHash,
  findAutoHex,
  findBreakpointClosers,
  scanBoardUtility,
  type BuilderDensity,
  type BuilderSnapshot,
  type StageKey,
} from '../builder/boardRules';
import { SET19_PLAYBOOKS, matchPlaybooks } from '../builder/set19Playbooks';
import { recommendSlams } from '../builder/itemSlamEngine';
import { HexBoard } from './HexBoard';
import { PlaybookStrip } from './PlaybookStrip';
import { ItemSlamPanel } from './ItemSlamPanel';
import { BuilderTray } from './BuilderTray';
import { BuilderCoachBubble } from './BuilderCoachBubble';

export const BUILDER_STORAGE_KEY = 'hexline_builder_v2';
export const BUILDER_DENSITY_KEY = 'hexline_builder_density_v1';

export type BuilderState = BuilderSnapshot;

interface SquadBuilderProps {
  data: Set19FullData | null;
  lang: UiLang;
  state: BuilderSnapshot;
  isDemoMode: boolean;
  onChange: (next: BuilderSnapshot) => void;
  onSendToCoach: (unitIds: string[], componentIds: string[]) => void;
  onInspectInCodex: (query: string) => void;
}

const STAGES: StageKey[] = ['stage2', 'stage3', 'stage4', 'stage5'];

function loadDensity(): BuilderDensity {
  try {
    const saved = window.localStorage.getItem(BUILDER_DENSITY_KEY);
    if (saved === 'pro' || saved === 'basic') return saved;
  } catch {
    // ignore
  }
  return 'basic';
}

export function SquadBuilder({
  data,
  lang,
  state,
  isDemoMode,
  onChange,
  onSendToCoach,
  onInspectInCodex,
}: SquadBuilderProps) {
  const [density, setDensity] = useState<BuilderDensity>(loadDensity);
  const [activePlaybookId, setActivePlaybookId] = useState<string | null>(null);
  const [armedItemId, setArmedItemId] = useState<string | null>(null);
  const [traitFilter, setTraitFilter] = useState<string | null>(null);
  const [utilityHighlightIds, setUtilityHighlightIds] = useState<string[]>([]);
  const undoStackRef = useRef<BuilderSnapshot[]>([]);
  const stateRef = useRef<BuilderSnapshot>(state);
  stateRef.current = state;
  const [undoCount, setUndoCount] = useState(0);

  const index = useMemo(() => (data ? buildBuilderIndex(data) : null), [data]);

  const commit = useCallback(
    (nextOrFn: BuilderSnapshot | ((prev: BuilderSnapshot) => BuilderSnapshot)) => {
      const prev = stateRef.current;
      const next = typeof nextOrFn === 'function' ? nextOrFn(prev) : nextOrFn;
      if (next === prev) return;
      undoStackRef.current = [...undoStackRef.current.slice(-9), prev];
      stateRef.current = next;
      setUndoCount(undoStackRef.current.length);
      onChange(next);
    },
    [onChange],
  );

  const handleUndo = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const prev = stack[stack.length - 1];
    undoStackRef.current = stack.slice(0, -1);
    setUndoCount(undoStackRef.current.length);
    onChange(prev);
  }, [onChange]);

  // Keyboard shortcuts: Ctrl+Z for Undo, Escape to disarm item
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        handleUndo();
      } else if (e.key === 'Escape' && armedItemId) {
        setArmedItemId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo, armedItemId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(BUILDER_DENSITY_KEY, density);
    } catch {
      // ignore
    }
  }, [density]);

  const telemetry = useMemo(() => {
    if (!index) return null;
    const activeTraits = computeActiveTraits(state.units, index);
    const warnings = checkPositioning(state.units, index);
    const { closers, excessTraits } = findBreakpointClosers(state.units, activeTraits, state.level, index);
    const utility = scanBoardUtility(state.units, index);
    const matchedPlaybooks = matchPlaybooks(state.units, state.heldComponents, index);
    const selectedPb =
      SET19_PLAYBOOKS.find((p) => p.id === activePlaybookId) ?? matchedPlaybooks[0]?.playbook ?? null;
    const slamReport = recommendSlams(
      state.heldComponents,
      state.units,
      selectedPb,
      utility,
      state.stage,
      index,
      lang,
    );
    return { activeTraits, warnings, closers, excessTraits, utility, matchedPlaybooks, selectedPb, slamReport };
  }, [index, state, activePlaybookId, lang]);

  const handleDropUnit = useCallback(
    (unitId: string, row: number, col: number) => {
      if (!index || !index.unitsById.has(unitId)) return;
      const existingAtTarget = state.units.find((u) => u.row === row && u.col === col);
      let nextUnits;
      if (existingAtTarget) {
        nextUnits = state.units.map((u) =>
          u.row === row && u.col === col ? { ...u, unitId, itemIds: [] } : u,
        );
      } else if (state.units.length >= 10) {
        toast.error(lang === 'vi' ? 'Bàn cờ tối đa 10 tướng' : 'Board capped at 10 units');
        return;
      } else {
        nextUnits = [...state.units, { unitId, row, col, itemIds: [] }];
      }
      commit({
        ...state,
        level: Math.max(state.level, Math.min(10, nextUnits.length)),
        units: nextUnits,
      });
    },
    [index, state, commit, lang],
  );

  const handleQuickAddUnit = useCallback(
    (unitId: string) => {
      if (!index) return;
      const unit = index.unitsById.get(unitId);
      if (!unit) return;
      commit((prev) => {
        if (prev.units.length >= 10) {
          toast.error(lang === 'vi' ? 'Bàn cờ tối đa 10 tướng' : 'Board capped at 10 units');
          return prev;
        }
        const slot = findAutoHex(unit, prev.units);
        if (!slot) return prev;
        const nextUnits = [...prev.units, { unitId, row: slot.row, col: slot.col, itemIds: [] }];
        return {
          ...prev,
          level: Math.max(prev.level, Math.min(10, nextUnits.length)),
          units: nextUnits,
        };
      });
    },
    [index, commit, lang],
  );

  const handleMoveHex = useCallback(
    (fr: number, fc: number, tr: number, tc: number) => {
      if (fr === tr && fc === tc) return;
      const src = state.units.find((u) => u.row === fr && u.col === fc);
      if (!src) return;
      const dst = state.units.find((u) => u.row === tr && u.col === tc);
      const nextUnits = state.units.map((u) => {
        if (u.row === fr && u.col === fc) return { ...u, row: tr, col: tc };
        if (dst && u.row === tr && u.col === tc) return { ...u, row: fr, col: fc };
        return u;
      });
      commit({ ...state, units: nextUnits });
    },
    [state, commit],
  );

  const handleRemoveHex = useCallback(
    (row: number, col: number) => {
      commit({ ...state, units: state.units.filter((u) => !(u.row === row && u.col === col)) });
    },
    [state, commit],
  );

  const handleEquipItem = useCallback(
    (row: number, col: number, itemId: string) => {
      if (!index) return;
      const target = state.units.find((u) => u.row === row && u.col === col);
      if (!target) return;
      const unit = index.unitsById.get(target.unitId);
      const item = index.itemsById.get(itemId);
      if (!unit || !item) return;

      const check = canEquipItem(unit, item, target.itemIds, index);
      if (!check.ok) {
        toast.error(lang === 'vi' ? check.reasonVi : check.reasonEn);
        return;
      }

      const nextUnits = state.units.map((u) =>
        u.row === row && u.col === col ? { ...u, itemIds: [...u.itemIds, itemId] } : u,
      );
      commit({ ...state, units: nextUnits });
      setArmedItemId(null);
    },
    [index, state, commit, lang],
  );

  const handleUnequipItem = useCallback(
    (row: number, col: number, itemIdx: number) => {
      const nextUnits = state.units.map((u) => {
        if (u.row !== row || u.col !== col) return u;
        const copy = [...u.itemIds];
        copy.splice(itemIdx, 1);
        return { ...u, itemIds: copy };
      });
      commit({ ...state, units: nextUnits });
    },
    [state, commit],
  );

  const handleTransferItems = useCallback(
    (fr: number, fc: number, tr: number, tc: number) => {
      if (!index) return;
      const src = state.units.find((u) => u.row === fr && u.col === fc);
      const dst = state.units.find((u) => u.row === tr && u.col === tc);
      if (!src || !dst) return;
      const dstUnit = index.unitsById.get(dst.unitId);
      if (!dstUnit) return;

      const moved: string[] = [...dst.itemIds];
      const kept: string[] = [];
      for (const iid of src.itemIds) {
        const it = index.itemsById.get(iid);
        if (!it) continue;
        const check = canEquipItem(dstUnit, it, moved, index);
        if (check.ok) moved.push(iid);
        else kept.push(iid);
      }

      const nextUnits = state.units.map((u) => {
        if (u.row === fr && u.col === fc) return { ...u, itemIds: kept };
        if (u.row === tr && u.col === tc) return { ...u, itemIds: moved };
        return u;
      });
      commit({ ...state, units: nextUnits });
      toast.success(lang === 'vi' ? 'Đã chuyển trang bị' : 'Items transferred');
    },
    [index, state, commit, lang],
  );

  const handleAddComponent = useCallback(
    (compId: string) => {
      commit((prev) => {
        if (prev.heldComponents.length >= 8) {
          toast.error(lang === 'vi' ? 'Khay mảnh đồ đã đầy (8/8)' : 'Component bench full (8/8)');
          return prev;
        }
        return { ...prev, heldComponents: [...prev.heldComponents, compId] };
      });
    },
    [commit, lang],
  );

  const handleClickTrayItem = useCallback(
    (item: Set19ItemFull) => {
      if (item.tier === 'component') {
        handleAddComponent(item.id);
        return;
      }
      setArmedItemId((prev) => (prev === item.id ? null : item.id));
    },
    [handleAddComponent],
  );

  const handleQuickEquipSlam = useCallback(
    (itemId: string, targetUnitId: string | null) => {
      if (!index) return;
      const target =
        (targetUnitId ? state.units.find((u) => u.unitId === targetUnitId && u.itemIds.length < 3) : null) ??
        state.units.find((u) => u.itemIds.length < 3);
      if (!target) {
        toast.error(lang === 'vi' ? 'Đặt tướng lên bàn trước khi gắn đồ' : 'Place a unit first to equip');
        return;
      }
      const item = index.itemsById.get(itemId);
      const unit = index.unitsById.get(target.unitId);
      if (!item || !unit) return;
      const check = canEquipItem(unit, item, target.itemIds, index);
      if (!check.ok) {
        toast.error(lang === 'vi' ? check.reasonVi : check.reasonEn);
        return;
      }
      // Consume matching recipe components from held bench
      const remaining = [...state.heldComponents];
      for (const cid of item.componentIds) {
        const idx = remaining.indexOf(cid);
        if (idx >= 0) remaining.splice(idx, 1);
      }
      commit({
        ...state,
        heldComponents: remaining,
        units: state.units.map((u) =>
          u.row === target.row && u.col === target.col ? { ...u, itemIds: [...u.itemIds, itemId] } : u,
        ),
      });
    },
    [index, state, commit, lang],
  );

  const handleApplyPlaybookStage = useCallback(
    (pbId?: string) => {
      const targetId = pbId ?? activePlaybookId ?? telemetry?.matchedPlaybooks[0]?.playbook.id;
      const pb = SET19_PLAYBOOKS.find((p) => p.id === targetId);
      if (!pb) return;
      const st = pb.stages[state.stage];
      const nextUnits = st.units.map((s) => ({
        unitId: s.unitId,
        row: s.row,
        col: s.col,
        itemIds: [...(s.items ?? [])],
      }));
      commit({
        ...state,
        level: Math.max(STAGE_LABELS[state.stage].defaultLevel, Math.min(10, nextUnits.length)),
        units: nextUnits,
      });
      setActivePlaybookId(pb.id);
    },
    [activePlaybookId, telemetry, state, commit],
  );

  const handleShare = useCallback(() => {
    const hash = encodeBoardHash(state);
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, '', hash);
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(url).catch(() => {});
    }
    toast.success(lang === 'vi' ? 'Đã tạo & sao chép link bàn cờ' : 'Board link copied to URL');
  }, [state, lang]);

  const handleClickAugment = useCallback(
    (augId: string) => {
      if (state.augments.includes(augId) || state.augments.length >= 3) return;
      commit({ ...state, augments: [...state.augments, augId] });
    },
    [state, commit],
  );

  if (!index || !telemetry) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-xs text-ink-muted">
        Loading Set 19 Builder...
      </div>
    );
  }

  const activePbObj = activePlaybookId ? SET19_PLAYBOOKS.find((p) => p.id === activePlaybookId) ?? null : null;
  const ghostSlots = activePbObj ? activePbObj.stages[state.stage].units : [];
  const boardFingerprint = `${state.stage}|${state.level}|${state.units.map((u) => `${u.unitId}@${u.row}${u.col}:${u.itemIds.join(',')}`).join(';')}|${state.heldComponents.join(',')}`;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-2.5 sm:px-4 py-2.5 pb-16">
      <div className="max-w-[1440px] mx-auto space-y-2.5">
        {/* Top Action Strip (Zero Clutter) */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-surface">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Stage 2 | 3 | 4 | 5 */}
            <div role="group" aria-label="Stage" className="inline-flex rounded border border-border bg-canvas p-0.5">
              {STAGES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onChange({ ...state, stage: st, level: Math.max(state.level, STAGE_LABELS[st].defaultLevel) })}
                  className={`font-mono text-[11px] px-2 py-0.5 rounded cursor-pointer ${
                    state.stage === st
                      ? 'bg-amber-soft text-amber-accent font-semibold'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {lang === 'vi' ? STAGE_LABELS[st].vi : `S${STAGE_LABELS[st].num}`}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleUndo}
              disabled={undoCount === 0}
              title="Undo (Ctrl+Z)"
              className="inline-flex items-center gap-1 h-7 px-2 rounded border border-border bg-canvas text-[11px] text-ink-secondary hover:text-ink disabled:opacity-40 cursor-pointer"
            >
              <Undo2 className="w-3 h-3" strokeWidth={1.75} />
              <span className="hidden sm:inline">Undo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActivePlaybookId(null);
                commit({ ...state, units: [], heldComponents: [], augments: [] });
              }}
              disabled={state.units.length === 0 && state.heldComponents.length === 0}
              className="inline-flex items-center gap-1 h-7 px-2 rounded border border-border bg-canvas text-[11px] text-ink-secondary hover:text-danger disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" strokeWidth={1.75} />
              <span className="hidden sm:inline">{lang === 'vi' ? 'Xóa Bàn' : 'Clear'}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1 h-7 px-2 rounded border border-border bg-canvas text-[11px] text-ink-secondary hover:text-amber-accent cursor-pointer"
            >
              <Share2 className="w-3 h-3" strokeWidth={1.75} />
              <span className="hidden sm:inline">{lang === 'vi' ? 'Sao Chép Link' : 'Share'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={state.level}
              onChange={(e) => onChange({ ...state, level: Number(e.target.value) })}
              aria-label="Board level"
              className="h-7 px-1.5 rounded border border-border bg-canvas text-[11px] font-mono text-ink"
            >
              {[3, 4, 5, 6, 7, 8, 9, 10].map((lvl) => (
                <option key={lvl} value={lvl}>
                  Lvl {lvl}
                </option>
              ))}
            </select>
            <span className="font-mono text-[11px] tabular-nums px-1.5 py-0.5 rounded border border-border bg-canvas text-ink-secondary">
              {state.units.length}/{state.level}
            </span>

            {/* Basic | Pro Density Switch */}
            <div role="group" aria-label="Builder density" className="inline-flex rounded border border-border bg-canvas p-0.5">
              <button
                type="button"
                onClick={() => setDensity('basic')}
                className={`font-mono text-[11px] px-2 py-0.5 rounded cursor-pointer ${
                  density === 'basic'
                    ? 'bg-elevated text-ink font-semibold'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {lang === 'vi' ? 'Cơ Bản' : 'Basic'}
              </button>
              <button
                type="button"
                onClick={() => setDensity('pro')}
                className={`font-mono text-[11px] px-2 py-0.5 rounded cursor-pointer ${
                  density === 'pro'
                    ? 'bg-amber-soft text-amber-accent font-semibold'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {lang === 'vi' ? 'Cao Thủ' : 'Pro'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => onSendToCoach(state.units.map((u) => u.unitId), state.heldComponents)}
              disabled={state.units.length === 0}
              className="hidden md:inline-flex items-center gap-1 h-7 px-2.5 rounded border border-amber-border bg-amber-soft text-amber-accent text-[11px] font-mono disabled:opacity-40 cursor-pointer"
            >
              <span>{lang === 'vi' ? 'Coach sâu' : 'Deep Coach'}</span>
              <ArrowRight className="w-3 h-3" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* 3-Column Board Arena */}
        <div className="grid grid-cols-1 lg:grid-cols-[215px_1fr_275px] gap-2.5 items-start">
          {/* Left Column: Active Traits & +1 Moc */}
          <aside className="rounded-lg border border-border bg-surface p-2 space-y-2 min-w-0">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-[10.5px] font-mono uppercase tracking-wider text-ink-secondary">
                {lang === 'vi' ? 'Tộc / Hệ' : 'Traits'}
              </h2>
              <span className="font-mono text-[10px] tabular-nums text-amber-accent">
                {telemetry.activeTraits.filter((t) => t.active).length}
              </span>
            </div>

            {telemetry.activeTraits.length === 0 ? (
              <p className="text-[11px] text-ink-muted px-0.5">
                {lang === 'vi' ? 'Kéo hoặc bấm tướng để lên bàn.' : 'Click or drag units onto hexes.'}
              </p>
            ) : (
              <div className="space-y-1 max-h-[250px] overflow-y-auto pr-0.5">
                {telemetry.activeTraits.map((item) => (
                  <button
                    key={item.trait.id}
                    type="button"
                    onClick={() =>
                      setTraitFilter((prev) => (prev === item.trait.name ? null : item.trait.name))
                    }
                    title={lang === 'vi' ? item.effectTextVi : item.effectTextEn}
                    className={`w-full flex items-center justify-between gap-1.5 px-1.5 py-1 rounded border text-left text-[11px] transition-colors duration-100 cursor-pointer ${
                      item.active
                        ? 'border-amber-border/45 bg-canvas text-ink'
                        : 'border-transparent bg-canvas/35 text-ink-muted hover:text-ink'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <img
                        src={item.trait.icon}
                        alt={item.trait.name}
                        referrerPolicy="no-referrer"
                        data-game-icon-status="loaded"
                        className="w-4 h-4 rounded-sm object-cover shrink-0"
                      />
                      <span className="truncate">
                        {lang === 'vi' ? item.trait.viName : item.trait.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 font-mono text-[10px] tabular-nums">
                      {item.deadWeight && (
                        <span
                          title={lang === 'vi' ? 'Thừa mốc tộc' : 'Excess trait weight'}
                          className="text-warn"
                        >
                          +{item.count - item.reached}
                        </span>
                      )}
                      <span className={item.active ? 'text-amber-accent font-semibold' : 'text-ink-muted'}>
                        {item.count}{item.nextMin ? `/${item.nextMin}` : ''}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* +1 Moc Wing-Maker Strip */}
            {state.units.length >= 2 && telemetry.closers.length > 0 && (
              <div className="pt-2 border-t border-border/70 space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-wider text-amber-accent">
                  {lang === 'vi' ? '+1 Mốc' : '+1 Closer'}
                </div>
                {telemetry.closers.map((cl) => (
                  <button
                    key={cl.unit.id}
                    type="button"
                    onClick={() => handleQuickAddUnit(cl.unit.id)}
                    className="w-full flex items-center gap-1.5 p-1 rounded border border-border bg-canvas hover:border-amber-border text-left cursor-pointer"
                  >
                    <img
                      src={cl.unit.icon}
                      alt={cl.unit.displayName}
                      referrerPolicy="no-referrer"
                      data-game-icon-status="loaded"
                      className="w-5 h-5 rounded-sm object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10.5px] font-medium text-ink truncate">
                        {lang === 'vi' ? cl.unit.viName : cl.unit.displayName}
                      </div>
                      <div className="text-[9.5px] text-ink-muted truncate">
                        +{cl.closesTraits.join(', ')}
                      </div>
                    </div>
                    <Plus className="w-3 h-3 text-amber-accent shrink-0" strokeWidth={1.75} />
                  </button>
                ))}
              </div>
            )}
          </aside>

          {/* Center Column: 4x7 Hex Grid */}
          <section className="rounded-lg border border-border bg-surface p-2 sm:p-3 min-w-0">
            <HexBoard
              units={state.units}
              ghostSlots={ghostSlots}
              warnings={telemetry.warnings}
              index={index}
              lang={lang}
              armedItemId={armedItemId}
              onCancelArm={() => setArmedItemId(null)}
              onDropUnit={handleDropUnit}
              onMoveHex={handleMoveHex}
              onRemoveHex={handleRemoveHex}
              onEquipItem={handleEquipItem}
              onUnequipItem={handleUnequipItem}
              onTransferItems={handleTransferItems}
              onInspectInCodex={onInspectInCodex}
              onApplyStage={activePbObj ? () => handleApplyPlaybookStage(activePbObj.id) : undefined}
              stageNum={STAGE_LABELS[state.stage].num}
            />
          </section>

          {/* Right Column: Utility, My Components & Smart Slam */}
          <ItemSlamPanel
            units={state.units}
            heldComponents={state.heldComponents}
            augments={state.augments}
            utility={telemetry.utility}
            slamReport={telemetry.slamReport}
            density={density}
            index={index}
            lang={lang}
            onAddComponent={handleAddComponent}
            onRemoveComponentAt={(idx) => {
              const next = [...state.heldComponents];
              next.splice(idx, 1);
              commit({ ...state, heldComponents: next });
            }}
            onRemoveAugmentAt={(idx) => {
              const next = [...state.augments];
              next.splice(idx, 1);
              commit({ ...state, augments: next });
            }}
            onFilterUtilityItems={(ids) => {
              setUtilityHighlightIds(ids);
              toast.info(lang === 'vi' ? 'Đã làm nổi bật đồ bù hiệu ứng ở khay dưới' : 'Highlighted matching utility items below');
            }}
            onQuickEquipSlam={handleQuickEquipSlam}
          />
        </div>

        {/* Live Opener Playbook Strip */}
        <PlaybookStrip
          matches={telemetry.matchedPlaybooks}
          activePlaybookId={activePlaybookId}
          stage={state.stage}
          index={index}
          lang={lang}
          onSelectPlaybook={setActivePlaybookId}
          onApplyStage={handleApplyPlaybookStage}
        />

        {/* Bottom Dual-Tray */}
        <BuilderTray
          index={index}
          lang={lang}
          density={density}
          traitFilter={traitFilter}
          onClearTraitFilter={() => setTraitFilter(null)}
          utilityHighlightIds={utilityHighlightIds}
          onClearUtilityHighlight={() => setUtilityHighlightIds([])}
          armedItemId={armedItemId}
          onQuickAddUnit={handleQuickAddUnit}
          onClickItem={handleClickTrayItem}
          onClickAugment={handleClickAugment}
        />
      </div>

      {/* Floating Challenger Coach Bubble */}
      <BuilderCoachBubble
        context={{
          stage: state.stage,
          level: state.level,
          units: state.units,
          heldComponents: state.heldComponents,
          activeTraits: telemetry.activeTraits,
          closers: telemetry.closers,
          excessTraits: telemetry.excessTraits,
          utility: telemetry.utility,
          positioningWarnings: telemetry.warnings,
          matchedPlaybooks: telemetry.matchedPlaybooks,
          slamReport: telemetry.slamReport,
          index,
        }}
        lang={lang}
        isDemoMode={isDemoMode}
        boardFingerprint={boardFingerprint}
      />
    </div>
  );
}
