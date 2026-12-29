import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Hammer, Heart, Lock, Magnet, Plus, Sparkles, Wand2, X } from 'lucide-react';
import { toast } from 'sonner';
import type { UiLang } from '../api/types';
import type { Set19FullData, Set19ItemFull } from '../demo/set19FullLoader';
import { analyzeAugmentBalance, buildAugmentClassMap } from '../builder/augmentClassifier';
import {
  aggregateCopyCounts,
  createEmptyBench,
  findMergeCandidates,
  mergeThreeCopies,
  sellUnitGold,
  suggestBenchSellForInterest,
  type BenchSellSuggestion,
  type BenchUnit,
  type MergeCandidate,
} from '../builder/benchEngine';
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
  type HexUnit,
  type StageKey,
} from '../builder/boardRules';
import {
  CONSUMABLES_META,
  applyDuplicator,
  applyMagneticRemover,
  applyReforgerItem,
  getAnvilPool,
  splitItemsToShelves,
  type ConsumableKind,
} from '../builder/consumablesEngine';
import {
  XP_TO_NEXT,
  applyRoundOutcome,
  calcMaxInterest,
  createInitialMatchState,
  evaluateEconVerdict,
  type MatchState,
} from '../builder/econEngine';
import { recommendSlams } from '../builder/itemSlamEngine';
import {
  ENEMY_THREAT_CHIPS,
  applyPositioningPreset,
  planCounterPositioning,
  type PositioningPresetId,
} from '../builder/positioningEngine';
import { computeRollOdds } from '../builder/rollOddsEngine';
import { SET19_PLAYBOOKS, matchPlaybooks } from '../builder/set19Playbooks';
import { AugmentInspectorPanel } from './AugmentInspectorPanel';
import { BenchBar } from './BenchBar';
import { BuilderCoachBubble } from './BuilderCoachBubble';
import { GameIcon } from './GameIcon';
import { HexBoard } from './HexBoard';
import { ShopEconDock } from './ShopEconDock';
import { StageTimelineBar } from './StageTimelineBar';

export const BUILDER_STORAGE_KEY = 'hexline_builder_v2';
export const BUILDER_DENSITY_KEY = 'hexline_builder_density_v1';
export const MATCH_MODE_KEY = 'hexline_match_mode_v1';
export const MATCH_STATE_KEY = 'hexline_match_state_v1';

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

function loadDensity(): BuilderDensity {
  try {
    const saved = window.localStorage.getItem(BUILDER_DENSITY_KEY);
    if (saved === 'pro' || saved === 'basic') return saved;
  } catch { /* ignore */ }
  return 'basic';
}

function loadMatchState(): MatchState {
  try {
    const raw = window.localStorage.getItem(MATCH_STATE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as MatchState;
      if (p && typeof p.hp === 'number' && typeof p.gold === 'number') return p;
    }
  } catch { /* ignore */ }
  return createInitialMatchState();
}

function normalizeBench(raw?: Array<BenchUnit | null>): Array<BenchUnit | null> {
  if (!raw || raw.length === 0) return createEmptyBench();
  const out = createEmptyBench();
  for (let i = 0; i < 9; i++) out[i] = raw[i] ?? null;
  return out;
}

const VERDICT_META: Record<string, { vi: string; en: string; cls: string }> = {
  SAVE: { vi: 'GIỮ TIỀN', en: 'SAVE', cls: 'border-ok/45 bg-ok-soft text-ok' },
  LEVEL: { vi: 'LÊN CẤP', en: 'LEVEL', cls: 'border-amber-border bg-amber-soft text-amber-accent' },
  SLOW_ROLL: { vi: 'SLOW ROLL', en: 'SLOW ROLL', cls: 'border-amber-border bg-amber-soft text-amber-accent' },
  ROLL_DOWN: { vi: 'ROLL MẠNH', en: 'ROLL DOWN', cls: 'border-warn/45 bg-warn-soft text-warn' },
  ALL_IN: { vi: 'ALL-IN', en: 'ALL-IN', cls: 'border-danger/50 bg-danger-soft text-danger' },
};

const CONSUMABLE_ICON: Record<ConsumableKind, typeof Magnet> = {
  magnetic_remover: Magnet,
  reforger: Hammer,
  duplicator: Copy,
  lesser_duplicator: Wand2,
  anvil: Sparkles,
};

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
  const [match, setMatch] = useState<MatchState>(loadMatchState);
  const [contestedMode, setContestedMode] = useState(false);
  const [activePlaybookId, setActivePlaybookId] = useState<string | null>(null);
  const [armedItemId, setArmedItemId] = useState<string | null>(null);
  const [armedConsumable, setArmedConsumable] = useState<ConsumableKind | null>(null);
  const [anvilOpen, setAnvilOpen] = useState(false);
  const [anvilTier, setAnvilTier] = useState<'component' | 'combined' | 'artifact'>('combined');
  const [traitFilter, setTraitFilter] = useState<string | null>(null);
  const [utilityHighlightIds, setUtilityHighlightIds] = useState<string[]>([]);

  const undoStackRef = useRef<BuilderSnapshot[]>([]);
  const stateRef = useRef<BuilderSnapshot>(state);
  stateRef.current = state;
  const [undoCount, setUndoCount] = useState(0);

  const index = useMemo(() => (data ? buildBuilderIndex(data) : null), [data]);
  const augClassMap = useMemo(() => (data ? buildAugmentClassMap(data) : new Map()), [data]);
  const bench = useMemo(() => normalizeBench(state.bench), [state.bench]);
  const completedBag = useMemo(() => state.completedItemBag ?? [], [state.completedItemBag]);

  useEffect(() => {
    try { window.localStorage.setItem(BUILDER_DENSITY_KEY, density); } catch { /* ignore */ }
  }, [density]);
  useEffect(() => {
    try { window.localStorage.setItem(MATCH_STATE_KEY, JSON.stringify(match)); } catch { /* ignore */ }
  }, [match]);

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
    stateRef.current = prev;
    setUndoCount(undoStackRef.current.length);
    onChange(prev);
  }, [onChange]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        handleUndo();
      } else if (e.key === 'Escape') {
        setArmedItemId(null);
        setArmedConsumable(null);
        setAnvilOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo]);

  const telemetry = useMemo(() => {
    if (!index) return null;
    const activeTraits = computeActiveTraits(state.units, index, state.augments, augClassMap);
    const warnings = checkPositioning(state.units, index);
    const { closers, excessTraits } = findBreakpointClosers(state.units, activeTraits, state.level, index);
    const utility = scanBoardUtility(state.units, index);
    const matchedPlaybooks = matchPlaybooks(state.units, state.heldComponents, index);
    const selectedPb =
      SET19_PLAYBOOKS.find((p) => p.id === activePlaybookId) ?? matchedPlaybooks[0]?.playbook ?? null;
    const slamReport = recommendSlams(state.heldComponents, state.units, selectedPb, utility, state.stage, index, lang);

    const maxInterest = calcMaxInterest(state.augments, augClassMap);
    const copiesMap = aggregateCopyCounts(state.units, bench);
    const mergeCandidates = findMergeCandidates(state.units, bench, index);
    const hasTwoStarCarry = state.units.some(
      (u) => (u.star ?? 1) >= 2 && (u.itemIds.length >= 2 || u.unitId === selectedPb?.carryId),
    );
    const hasPair = Array.from(copiesMap.values()).some((c) => c.isPair);
    const isRerollLine = Boolean(
      selectedPb && (selectedPb.id.includes('hyperpop') || selectedPb.id.includes('beach_pop')),
    );
    const targetLevel = Math.max(state.level, STAGE_LABELS[state.stage].defaultLevel);
    const econ = evaluateEconVerdict(match, state.level, maxInterest, targetLevel, hasTwoStarCarry, hasPair, isRerollLine, lang);
    const sellSuggestion = suggestBenchSellForInterest(match.gold, maxInterest, state.units, bench, selectedPb, index, lang);

    const chasePair = Array.from(copiesMap.values()).find((c) => c.isPair || c.nearThreeStar)?.unitId;
    const rollTargetId = chasePair ?? selectedPb?.carryId ?? state.units[0]?.unitId ?? null;
    const topRollOdds = rollTargetId
      ? computeRollOdds({
          unitId: rollTargetId,
          level: state.level,
          rollBudget: Math.max(10, match.gold),
          units: state.units,
          bench,
          contestedCopies: contestedMode ? 3 : 0,
          index,
          lang,
        })
      : null;

    const augmentBalance = analyzeAugmentBalance(state.augments, augClassMap, !isRerollLine, lang);

    return {
      activeTraits,
      warnings,
      closers,
      excessTraits,
      utility,
      matchedPlaybooks,
      selectedPb,
      slamReport,
      maxInterest,
      copiesMap,
      mergeCandidates,
      econ,
      sellSuggestion,
      topRollOdds,
      augmentBalance,
    };
  }, [index, augClassMap, state, bench, match, contestedMode, activePlaybookId, lang]);

  // Actions
  const handleSelectStage = (sk: StageKey) => {
    const num = Number(STAGE_LABELS[sk].num);
    setMatch((m) => ({ ...m, stage: num, round: 1 }));
    commit((prev) => ({
      ...prev,
      stage: sk,
      level: Math.max(prev.level, STAGE_LABELS[sk].defaultLevel),
    }));
  };

  const handleJumpRound = (st: number, rd: number) => {
    const sk = (`stage${Math.min(5, Math.max(2, st))}`) as StageKey;
    setMatch((m) => ({ ...m, stage: st, round: rd }));
    commit((prev) => ({ ...prev, stage: sk }));
  };

  const handleAddUnitAt = (unitId: string, row: number, col: number) => {
    if (!index) return;
    commit((prev) => {
      const existing = prev.units.find((u) => u.row === row && u.col === col);
      const rest = prev.units.filter((u) => !(u.row === row && u.col === col));
      if (!existing && prev.units.length >= prev.level) {
        toast.info(lang === 'vi' ? `Đủ trần Cấp ${prev.level}.` : `Board cap (${prev.level}) reached.`);
        return prev;
      }
      return { ...prev, units: [...rest, { unitId, row, col, star: 1, itemIds: [] }] };
    });
  };

  const handleQuickAddUnit = (unitId: string) => {
    if (!index) return;
    const unit = index.unitsById.get(unitId);
    if (!unit) return;
    commit((prev) => {
      const curBench = normalizeBench(prev.bench);
      const pos = prev.units.length < prev.level ? findAutoHex(unit, prev.units) : null;
      if (pos) {
        return { ...prev, units: [...prev.units, { unitId, row: pos.row, col: pos.col, star: 1, itemIds: [] }] };
      }
      const emptyB = curBench.findIndex((b) => b === null);
      if (emptyB >= 0) {
        curBench[emptyB] = { unitId, star: 1, itemIds: [] };
        toast.info(lang === 'vi' ? `Đã đặt ${unit.viName} xuống Hàng Chờ` : `Sent ${unit.displayName} to Bench`);
        return { ...prev, bench: curBench };
      }
      toast.info(lang === 'vi' ? 'Đủ trần bàn & hàng chờ (9/9).' : 'Board and bench full (9/9).');
      return prev;
    });
  };

  const handleMoveHex = (fr: number, fc: number, tr: number, tc: number) => {
    if (fr === tr && fc === tc) return;
    commit((prev) => {
      const src = prev.units.find((u) => u.row === fr && u.col === fc);
      if (!src) return prev;
      const dst = prev.units.find((u) => u.row === tr && u.col === tc);
      const others = prev.units.filter((u) => !((u.row === fr && u.col === fc) || (u.row === tr && u.col === tc)));
      const next: HexUnit[] = [...others, { ...src, row: tr, col: tc }];
      if (dst) next.push({ ...dst, row: fr, col: fc });
      return { ...prev, units: next };
    });
  };

  const handleMoveBenchToHex = (benchIdx: number, row: number, col: number) => {
    commit((prev) => {
      const curBench = normalizeBench(prev.bench);
      const bUnit = curBench[benchIdx];
      if (!bUnit) return prev;
      const dst = prev.units.find((u) => u.row === row && u.col === col);
      if (!dst && prev.units.length >= prev.level) {
        toast.info(lang === 'vi' ? `Đủ trần Cấp ${prev.level}.` : `Board cap reached.`);
        return prev;
      }
      const others = prev.units.filter((u) => !(u.row === row && u.col === col));
      curBench[benchIdx] = dst ? { unitId: dst.unitId, star: dst.star ?? 1, itemIds: dst.itemIds } : null;
      return {
        ...prev,
        units: [...others, { unitId: bUnit.unitId, row, col, star: bUnit.star, itemIds: bUnit.itemIds }],
        bench: curBench,
      };
    });
  };

  const handleRemoveHex = (row: number, col: number) => {
    if (!index) return;
    commit((prev) => {
      const tgt = prev.units.find((u) => u.row === row && u.col === col);
      if (!tgt) return prev;
      const shelves = tgt.itemIds.length > 0
        ? splitItemsToShelves(tgt.itemIds, prev.completedItemBag ?? [], prev.heldComponents, index)
        : { completedBag: prev.completedItemBag ?? [], heldComponents: prev.heldComponents };
      if (tgt.itemIds.length > 0) {
        toast.info(lang === 'vi' ? `Đã trả ${tgt.itemIds.length} đồ về Túi Đồ.` : `Returned ${tgt.itemIds.length} item(s) to bag.`);
      }
      return {
        ...prev,
        units: prev.units.filter((u) => !(u.row === row && u.col === col)),
        completedItemBag: shelves.completedBag,
        heldComponents: shelves.heldComponents,
      };
    });
  };

  const handleSetStar = (row: number, col: number, star: 1 | 2 | 3 | 4) => {
    commit((prev) => ({
      ...prev,
      units: prev.units.map((u) => (u.row === row && u.col === col ? { ...u, star } : u)),
    }));
  };

  const handleEquipItem = (row: number, col: number, itemId: string) => {
    if (!index) return;
    const item = index.itemsById.get(itemId);
    if (!item) return;
    commit((prev) => {
      const target = prev.units.find((u) => u.row === row && u.col === col);
      if (!target) return prev;
      const unitMeta = index.unitsById.get(target.unitId);
      if (!unitMeta) return prev;
      const check = canEquipItem(unitMeta, item, target.itemIds, index);
      if (!check.ok) {
        toast.warning(lang === 'vi' ? check.reasonVi : check.reasonEn);
        return prev;
      }
      // Consume from completedItemBag if it came from there
      const nextBag = [...(prev.completedItemBag ?? [])];
      const bagIdx = nextBag.indexOf(itemId);
      if (bagIdx >= 0 && armedItemId === itemId) nextBag.splice(bagIdx, 1);

      return {
        ...prev,
        completedItemBag: nextBag,
        units: prev.units.map((u) =>
          u.row === row && u.col === col ? { ...u, itemIds: [...u.itemIds, itemId] } : u,
        ),
      };
    });
    setArmedItemId(null);
  };

  const handleUnequipItem = (row: number, col: number, itemIdx: number) => {
    if (!index) return;
    commit((prev) => {
      const tgt = prev.units.find((u) => u.row === row && u.col === col);
      if (!tgt || !tgt.itemIds[itemIdx]) return prev;
      const removed = tgt.itemIds[itemIdx];
      const shelves = splitItemsToShelves([removed], prev.completedItemBag ?? [], prev.heldComponents, index);
      return {
        ...prev,
        completedItemBag: shelves.completedBag,
        heldComponents: shelves.heldComponents,
        units: prev.units.map((u) =>
          u.row === row && u.col === col
            ? { ...u, itemIds: u.itemIds.filter((_, i) => i !== itemIdx) }
            : u,
        ),
      };
    });
  };

  const handleToggleRadiant = (row: number, col: number, itemIdx: number) => {
    if (!index) return;
    commit((prev) => {
      const tgt = prev.units.find((u) => u.row === row && u.col === col);
      if (!tgt || !tgt.itemIds[itemIdx]) return prev;
      const curId = tgt.itemIds[itemIdx];
      const nextId = index.standardToRadiantMap.get(curId) ?? index.radiantToStandardMap.get(curId);
      if (!nextId) return prev;
      const isUp = index.standardToRadiantMap.has(curId);
      toast.success(
        lang === 'vi'
          ? (isUp ? `Nâng Ánh Sáng: ${index.itemsById.get(nextId)?.viName ?? nextId}` : `Về đồ Thường: ${index.itemsById.get(nextId)?.viName ?? nextId}`)
          : (isUp ? `Radiant: ${index.itemsById.get(nextId)?.name ?? nextId}` : `Standard: ${index.itemsById.get(nextId)?.name ?? nextId}`),
      );
      return {
        ...prev,
        units: prev.units.map((u) =>
          u.row === row && u.col === col
            ? { ...u, itemIds: u.itemIds.map((x, i) => (i === itemIdx ? nextId : x)) }
            : u,
        ),
      };
    });
  };

  const handleReforgeUnitItem = (row: number, col: number, itemIdx: number, replacementId: string | null) => {
    if (!index) return;
    commit((prev) => {
      const tgt = prev.units.find((u) => u.row === row && u.col === col);
      if (!tgt || !tgt.itemIds[itemIdx]) return prev;
      const nextItem = applyReforgerItem(tgt.itemIds[itemIdx], replacementId, index);
      if (!nextItem) return prev;
      toast.success(
        lang === 'vi' ? `Búa Rèn -> ${nextItem.viName}` : `Reforged -> ${nextItem.name}`,
      );
      return {
        ...prev,
        units: prev.units.map((u) =>
          u.row === row && u.col === col
            ? { ...u, itemIds: u.itemIds.map((x, i) => (i === itemIdx ? nextItem.id : x)) }
            : u,
        ),
      };
    });
  };

  const handleApplyConsumableToHex = (kind: ConsumableKind, row: number, col: number) => {
    if (!index) return;
    const tgt = stateRef.current.units.find((u) => u.row === row && u.col === col);
    if (!tgt) return;

    if (kind === 'magnetic_remover') {
      const res = applyMagneticRemover(
        stateRef.current.units,
        normalizeBench(stateRef.current.bench),
        { kind: 'board', row, col },
        stateRef.current.completedItemBag ?? [],
        stateRef.current.heldComponents,
        index,
      );
      if (res.removedCount === 0) {
        toast.info(lang === 'vi' ? 'Tướng này chưa cầm đồ.' : 'Unit has no items.');
      } else {
        commit({
          ...stateRef.current,
          units: res.units,
          bench: res.bench,
          completedItemBag: res.completedBag,
          heldComponents: res.heldComponents,
        });
        toast.success(
          lang === 'vi'
            ? `Nam Châm: đã tháo ${res.removedCount} đồ về Túi Đồ.`
            : `Removed ${res.removedCount} item(s) to bag.`,
        );
      }
    } else if (kind === 'duplicator' || kind === 'lesser_duplicator') {
      const res = applyDuplicator(
        stateRef.current.units,
        normalizeBench(stateRef.current.bench),
        tgt.unitId,
        kind === 'lesser_duplicator',
        index,
        lang,
      );
      if (!res.ok) {
        toast.warning(res.reason);
      } else {
        commit({ ...stateRef.current, bench: res.bench });
        const meta = index.unitsById.get(tgt.unitId);
        toast.success(
          lang === 'vi'
            ? `Đã nhân bản 1 bản ${meta?.viName ?? tgt.unitId} (1★) xuống Hàng Chờ.`
            : `Duplicated ${meta?.displayName ?? tgt.unitId} (1★) onto Bench.`,
        );
      }
    }
    setArmedConsumable(null);
  };

  const handleTransferItems = (fr: number, fc: number, tr: number, tc: number) => {
    if (!index) return;
    commit((prev) => {
      const src = prev.units.find((u) => u.row === fr && u.col === fc);
      const dst = prev.units.find((u) => u.row === tr && u.col === tc);
      if (!src || !dst) return prev;
      const dstMeta = index.unitsById.get(dst.unitId);
      if (!dstMeta) return prev;
      const nextDstItems = [...dst.itemIds];
      const keepSrc: string[] = [];
      for (const iid of src.itemIds) {
        const it = index.itemsById.get(iid);
        if (!it) continue;
        if (canEquipItem(dstMeta, it, nextDstItems, index).ok) nextDstItems.push(iid);
        else keepSrc.push(iid);
      }
      toast.success(lang === 'vi' ? 'Đã chuyển trang bị.' : 'Items transferred.');
      return {
        ...prev,
        units: prev.units.map((u) => {
          if (u.row === fr && u.col === fc) return { ...u, itemIds: keepSrc };
          if (u.row === tr && u.col === tc) return { ...u, itemIds: nextDstItems };
          return u;
        }),
      };
    });
  };

  const handleAddComponent = (compId: string) => {
    commit((prev) => {
      if (prev.heldComponents.length >= 8) {
        toast.info(lang === 'vi' ? 'Đủ 8 mảnh đồ.' : 'Component shelf full (8/8).');
        return prev;
      }
      return { ...prev, heldComponents: [...prev.heldComponents, compId] };
    });
  };

  const handleQuickEquipSlam = (itemId: string, targetUnitId: string | null) => {
    if (!index) return;
    const item = index.itemsById.get(itemId);
    if (!item) return;
    commit((prev) => {
      const tgt = (targetUnitId ? prev.units.find((u) => u.unitId === targetUnitId) : null) ?? prev.units[0];
      if (!tgt) {
        toast.info(lang === 'vi' ? 'Đặt 1 tướng lên bàn trước.' : 'Place a unit first.');
        return prev;
      }
      const meta = index.unitsById.get(tgt.unitId);
      if (!meta) return prev;
      const check = canEquipItem(meta, item, tgt.itemIds, index);
      if (!check.ok) {
        toast.warning(lang === 'vi' ? check.reasonVi : check.reasonEn);
        return prev;
      }
      const nextComps = [...prev.heldComponents];
      for (const cid of item.componentIds) {
        const idx = nextComps.indexOf(cid);
        if (idx >= 0) nextComps.splice(idx, 1);
      }
      toast.success(
        lang === 'vi'
          ? `Đã ghép ${item.viName} cho ${meta.viName}`
          : `Slammed ${item.name} on ${meta.displayName}`,
      );
      return {
        ...prev,
        heldComponents: nextComps,
        units: prev.units.map((u) =>
          u.row === tgt.row && u.col === tgt.col ? { ...u, itemIds: [...u.itemIds, itemId] } : u,
        ),
      };
    });
  };

  const handleDropToBench = (
    benchIdx: number,
    d: { unitId?: string; fromBoard?: string; fromBench?: number; consumable?: ConsumableKind },
  ) => {
    if (!index) return;
    if (d.consumable && d.consumable !== 'anvil') {
      const bSlot = bench[benchIdx];
      if (!bSlot) return;
      if (d.consumable === 'magnetic_remover') {
        const res = applyMagneticRemover(state.units, bench, { kind: 'bench', benchIdx }, completedBag, state.heldComponents, index);
        if (res.removedCount > 0) {
          commit({ ...state, units: res.units, bench: res.bench, completedItemBag: res.completedBag, heldComponents: res.heldComponents });
          toast.success(lang === 'vi' ? `Đã tháo ${res.removedCount} đồ về Túi.` : `Removed ${res.removedCount} item(s).`);
        }
      } else if (d.consumable === 'duplicator' || d.consumable === 'lesser_duplicator') {
        const res = applyDuplicator(state.units, bench, bSlot.unitId, d.consumable === 'lesser_duplicator', index, lang);
        if (!res.ok) toast.warning(res.reason);
        else commit({ ...state, bench: res.bench });
      }
      return;
    }

    commit((prev) => {
      const curBench = normalizeBench(prev.bench);
      if (d.fromBench !== undefined && !Number.isNaN(d.fromBench)) {
        if (d.fromBench === benchIdx) return prev;
        const tmp = curBench[benchIdx];
        curBench[benchIdx] = curBench[d.fromBench];
        curBench[d.fromBench] = tmp;
        return { ...prev, bench: curBench };
      }
      if (d.fromBoard) {
        const [r, c] = d.fromBoard.split(',').map(Number);
        const src = prev.units.find((u) => u.row === r && u.col === c);
        if (!src) return prev;
        const existingB = curBench[benchIdx];
        curBench[benchIdx] = { unitId: src.unitId, star: src.star ?? 1, itemIds: src.itemIds };
        const rest = prev.units.filter((u) => !(u.row === r && u.col === c));
        if (existingB) {
          rest.push({ unitId: existingB.unitId, row: r, col: c, star: existingB.star, itemIds: existingB.itemIds });
        }
        return { ...prev, units: rest, bench: curBench };
      }
      if (d.unitId && index.unitsById.has(d.unitId)) {
        curBench[benchIdx] = { unitId: d.unitId, star: 1, itemIds: [] };
        return { ...prev, bench: curBench };
      }
      return prev;
    });
  };

  const handleClickBenchSlot = (benchIdx: number) => {
    if (!index) return;
    const b = bench[benchIdx];
    if (!b) return;
    if (armedConsumable && armedConsumable !== 'anvil') {
      handleDropToBench(benchIdx, { consumable: armedConsumable });
      setArmedConsumable(null);
      return;
    }
    const unit = index.unitsById.get(b.unitId);
    if (!unit) return;
    commit((prev) => {
      const curBench = normalizeBench(prev.bench);
      if (prev.units.length >= prev.level) {
        toast.info(lang === 'vi' ? `Đủ trần Cấp ${prev.level}.` : `Board cap reached.`);
        return prev;
      }
      const pos = findAutoHex(unit, prev.units);
      if (!pos) return prev;
      curBench[benchIdx] = null;
      return {
        ...prev,
        units: [...prev.units, { unitId: b.unitId, row: pos.row, col: pos.col, star: b.star, itemIds: b.itemIds }],
        bench: curBench,
      };
    });
  };

  const handleSellDrop = (d: { fromBoard?: string; fromBench?: number }) => {
    if (!index) return;
    let earned = 0;
    commit((prev) => {
      const curBench = normalizeBench(prev.bench);
      if (d.fromBench !== undefined && !Number.isNaN(d.fromBench)) {
        const b = curBench[d.fromBench];
        const meta = b ? index.unitsById.get(b.unitId) : null;
        if (!b || !meta) return prev;
        earned = sellUnitGold(meta.cost, b.star);
        const shelves = splitItemsToShelves(b.itemIds, prev.completedItemBag ?? [], prev.heldComponents, index);
        curBench[d.fromBench] = null;
        return { ...prev, bench: curBench, completedItemBag: shelves.completedBag, heldComponents: shelves.heldComponents };
      }
      if (d.fromBoard) {
        const [r, c] = d.fromBoard.split(',').map(Number);
        const u = prev.units.find((x) => x.row === r && x.col === c);
        const meta = u ? index.unitsById.get(u.unitId) : null;
        if (!u || !meta) return prev;
        earned = sellUnitGold(meta.cost, u.star ?? 1);
        const shelves = splitItemsToShelves(u.itemIds, prev.completedItemBag ?? [], prev.heldComponents, index);
        return {
          ...prev,
          units: prev.units.filter((x) => !(x.row === r && x.col === c)),
          completedItemBag: shelves.completedBag,
          heldComponents: shelves.heldComponents,
        };
      }
      return prev;
    });
    if (earned > 0) {
      setMatch((m) => ({ ...m, gold: Math.min(200, m.gold + earned) }));
      toast.success(lang === 'vi' ? `Đã bán (+${earned}g)` : `Sold (+${earned}g)`);
    }
  };

  const handleMerge = (cand: MergeCandidate) => {
    if (!index) return;
    commit((prev) => {
      const res = mergeThreeCopies(prev.units, normalizeBench(prev.bench), cand.unitId, cand.star, index);
      const shelves = res.overflowItems.length > 0
        ? splitItemsToShelves(res.overflowItems, prev.completedItemBag ?? [], prev.heldComponents, index)
        : { completedBag: prev.completedItemBag ?? [], heldComponents: prev.heldComponents };
      const u = index.unitsById.get(cand.unitId);
      toast.success(
        lang === 'vi'
          ? `Đã gộp ${u?.viName ?? cand.unitId} lên ${cand.targetStar}★`
          : `Merged ${u?.displayName ?? cand.unitId} -> ${cand.targetStar}★`,
      );
      return {
        ...prev,
        units: res.units,
        bench: res.bench,
        completedItemBag: shelves.completedBag,
        heldComponents: shelves.heldComponents,
      };
    });
  };

  const handleApplySellSuggestion = (sugg: BenchSellSuggestion) => {
    const idxSet = new Set(sugg.sellIndices);
    commit((prev) => {
      const curBench = normalizeBench(prev.bench).map((b, i) => (idxSet.has(i) ? null : b));
      return { ...prev, bench: curBench };
    });
    setMatch((m) => ({ ...m, gold: Math.min(200, m.gold + sugg.totalGold) }));
    toast.success(lang === 'vi' ? `Đã bán (+${sugg.totalGold}g) -> ${sugg.newGold}g` : `Sold (+${sugg.totalGold}g)`);
  };

  const handleApplyStage = () => {
    if (!telemetry?.selectedPb) return;
    const plan = telemetry.selectedPb.stages[state.stage];
    const lvlMatch = plan.levelTarget.match(/(\d+)/);
    const nextLvl = lvlMatch ? Math.max(state.level, Number(lvlMatch[1])) : STAGE_LABELS[state.stage].defaultLevel;
    const defaultStar = (state.stage === 'stage2' ? 1 : 2) as 1 | 2 | 3;
    commit({
      ...state,
      level: nextLvl,
      units: plan.units.map((s) => ({
        unitId: s.unitId,
        row: s.row,
        col: s.col,
        star: s.star ?? defaultStar,
        itemIds: [...(s.items ?? [])],
      })),
    });
    toast.success(
      lang === 'vi'
        ? `Áp dụng ${STAGE_LABELS[state.stage].vi} (${telemetry.selectedPb.nameVi})`
        : `Applied ${STAGE_LABELS[state.stage].en}`,
    );
  };

  const handleRecordOutcome = (outcome: 'win' | 'loss', dmg: number) => {
    if (!telemetry) return;
    const summary = state.units.map((u) => index?.unitsById.get(u.unitId)?.displayName ?? u.unitId).slice(0, 4).join(', ');
    const { nextState, nextLevel } = applyRoundOutcome(
      match,
      outcome,
      dmg,
      telemetry.maxInterest,
      state.level,
      summary,
      state.units,
      bench,
    );
    const stageKey = (`stage${Math.min(5, Math.max(2, nextState.stage))}`) as StageKey;
    setMatch(nextState);
    if (nextLevel !== state.level || stageKey !== state.stage) {
      commit((prev) => ({ ...prev, level: nextLevel, stage: stageKey }));
    }
  };

  const handleBuyXp = () => {
    if (match.gold < 4 || state.level >= 10) return;
    let nextXp = match.xp + 4;
    let nextLvl = state.level;
    while (nextLvl < 10 && XP_TO_NEXT[nextLvl] && nextXp >= XP_TO_NEXT[nextLvl]) {
      nextXp -= XP_TO_NEXT[nextLvl];
      nextLvl++;
    }
    setMatch((m) => ({ ...m, gold: Math.max(0, m.gold - 4), xp: nextXp }));
    if (nextLvl !== state.level) commit((prev) => ({ ...prev, level: nextLvl }));
  };

  const handleClaimXp = (amount: number) => {
    let nextXp = match.xp + amount;
    let nextLvl = state.level;
    while (nextLvl < 10 && XP_TO_NEXT[nextLvl] && nextXp >= XP_TO_NEXT[nextLvl]) {
      nextXp -= XP_TO_NEXT[nextLvl];
      nextLvl++;
    }
    setMatch((m) => ({ ...m, xp: nextXp }));
    if (nextLvl !== state.level) commit((prev) => ({ ...prev, level: nextLvl }));
    toast.success(`+${amount} XP`);
  };

  const handleSetAugmentAt = (slotIdx: number, augId: string) => {
    commit((prev) => {
      const next = [...prev.augments];
      while (next.length < 3) next.push('');
      next[slotIdx] = augId;
      return { ...prev, augments: next.slice(0, 3) };
    });
  };

  const handleRemoveAugmentAt = (slotIdx: number) => {
    commit((prev) => {
      const next = [...prev.augments];
      if (slotIdx < next.length) next[slotIdx] = '';
      while (next.length > 0 && !next[next.length - 1]) next.pop();
      return { ...prev, augments: next };
    });
  };

  const handlePickAnvilItem = (item: Set19ItemFull) => {
    if (item.tier === 'component') {
      handleAddComponent(item.id);
    } else {
      commit((prev) => ({
        ...prev,
        completedItemBag: [...(prev.completedItemBag ?? []), item.id].slice(-24),
      }));
    }
    toast.success(
      lang === 'vi' ? `Đe Rèn: +${item.viName}` : `Anvil: +${item.name}`,
    );
    setAnvilOpen(false);
  };

  if (!data || !index || !telemetry) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-sm text-ink-muted font-mono">
        {lang === 'vi' ? 'Đang tải dữ liệu Set 19...' : 'Loading Set 19 dataset...'}
      </div>
    );
  }

  const ghostSlots =
    activePlaybookId && telemetry.selectedPb ? telemetry.selectedPb.stages[state.stage].units : [];
  const verdictMeta = VERDICT_META[telemetry.econ.verdict] ?? VERDICT_META.SAVE;
  const maxPillars = Math.max(5, Math.min(10, telemetry.maxInterest));
  const uniqueUnits = Array.from(new Set(state.units.map((u) => u.unitId)))
    .map((id) => index.unitsById.get(id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  const lockedUnits = uniqueUnits.filter((c) => Boolean(c.unlock));
  const catalystUnits = uniqueUnits.filter((c) => Boolean(c.unlocksUnits && c.unlocksUnits.length > 0));

  const utilBadges = [
    { key: 'sunder', full: lang === 'vi' ? 'Giảm Giáp' : 'Sunder', compact: lang === 'vi' ? 'Giáp' : 'Sunder', data: telemetry.utility.sunder },
    { key: 'shred', full: lang === 'vi' ? 'Giảm Kháng' : 'Shred', compact: lang === 'vi' ? 'Kháng' : 'Shred', data: telemetry.utility.shred },
    { key: 'wound', full: lang === 'vi' ? 'Vết Thương Sâu' : 'Wound', compact: lang === 'vi' ? 'Chống Hồi' : 'Wound', data: telemetry.utility.wound },
  ] as const;

  const coachCtx = {
    stage: state.stage,
    level: state.level,
    units: state.units,
    bench,
    heldComponents: state.heldComponents,
    activeTraits: telemetry.activeTraits,
    closers: telemetry.closers,
    excessTraits: telemetry.excessTraits,
    utility: telemetry.utility,
    positioningWarnings: telemetry.warnings,
    matchedPlaybooks: telemetry.matchedPlaybooks,
    slamReport: telemetry.slamReport,
    matchMode: true,
    match,
    econ: telemetry.econ,
    sellSuggestion: telemetry.sellSuggestion,
    topRollOdds: telemetry.topRollOdds,
    augmentBalance: telemetry.augmentBalance,
    index,
  };

  return (
    <div className="flex-1 overflow-y-auto bg-canvas">
      <div className="builder-shell py-2 flex flex-col gap-2 min-h-full">
        {/* Top Center Strip: Stage/Round Timeline + Win/Loss + Tools */}
        <StageTimelineBar
          stageKey={state.stage}
          match={match}
          density={density}
          undoCount={undoCount}
          lang={lang}
          onSelectStage={handleSelectStage}
          onJumpRound={handleJumpRound}
          onRecordWin={() => handleRecordOutcome('win', 0)}
          onRecordLoss={(dmg) => handleRecordOutcome('loss', dmg)}
          onRevertTo={(idx) => {
            const h = match.history[idx];
            if (!h) return;
            setMatch((m) => ({
              ...m,
              stage: h.stage,
              round: h.round,
              hp: h.hp,
              gold: h.gold,
              xp: h.xp,
              streak: h.streak,
              history: m.history.slice(0, idx),
            }));
            if (h.snapshotUnits) {
              commit({ ...state, level: h.level, units: h.snapshotUnits, bench: h.snapshotBench ?? bench });
            }
          }}
          onUndo={handleUndo}
          onClear={() => {
            commit({ stage: state.stage, level: STAGE_LABELS[state.stage].defaultLevel, units: [], bench: createEmptyBench(), heldComponents: [], completedItemBag: [], augments: [] });
            setActivePlaybookId(null);
          }}
          onShare={() => {
            const hash = encodeBoardHash({ ...state, bench, completedItemBag: completedBag });
            const url = `${window.location.origin}${window.location.pathname}${hash}`;
            window.history.replaceState(null, '', hash);
            navigator.clipboard?.writeText(url).catch(() => undefined);
            toast.success(lang === 'vi' ? 'Đã sao chép link đội hình!' : 'Share link copied!');
          }}
          onChangeDensity={setDensity}
          onResetMatch={() => {
            setMatch(createInitialMatchState());
            toast.info(lang === 'vi' ? 'Đã đặt lại sổ ván đấu.' : 'Match tracker reset.');
          }}
          onSendToCoach={() => onSendToCoach(Array.from(new Set(state.units.map((u) => u.unitId))), state.heldComponents)}
        />

        {/* 3-Column TFT Muscle-Memory Arena */}
        <div className="builder-arena">
          {/* Far-Left Vertical Rail: Components + Completed Bag + Consumables + Slam + Traits */}
          <aside className="space-y-2 min-w-0">
            {/* Components + Completed Bag + Consumable Belt */}
            <section
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const iid = e.dataTransfer.getData('application/x-tft-item');
                if (iid && index.itemsById.get(iid)?.tier === 'component') handleAddComponent(iid);
              }}
              className="rounded-lg border border-border bg-surface p-2 space-y-2"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-[10px] font-mono uppercase tracking-wider text-ink-secondary">
                  {lang === 'vi' ? 'Mảnh Đồ' : 'Components'}
                </h3>
                <span className="font-mono text-[9.5px] tabular-nums text-ink-muted">
                  {state.heldComponents.length}/8
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1">
                {Array.from({ length: 8 }).map((_, idx) => {
                  const cid = state.heldComponents[idx];
                  const comp = cid ? index.itemsById.get(cid) : null;
                  return comp ? (
                    <button
                      key={`${cid}-${idx}`}
                      type="button"
                      onClick={() =>
                        commit((prev) => ({
                          ...prev,
                          heldComponents: prev.heldComponents.filter((_, i) => i !== idx),
                        }))
                      }
                      title={lang === 'vi' ? `Xóa ${comp.viName}` : `Remove ${comp.name}`}
                      className="h-8 rounded border border-amber-border/70 bg-canvas flex items-center justify-center hover:border-danger cursor-pointer"
                    >
                      <img src={comp.icon} alt={comp.name} decoding="async" className="w-6 h-6 rounded-sm object-cover" />
                    </button>
                  ) : (
                    <div key={`ce-${idx}`} className="h-8 rounded border border-dashed border-border bg-canvas/40" />
                  );
                })}
              </div>

              {/* Completed Item Bag */}
              {completedBag.length > 0 && (
                <div className="pt-1.5 border-t border-border/60 space-y-1">
                  <div className="text-[9.5px] font-mono uppercase text-ink-muted">
                    {lang === 'vi' ? `Túi Đồ Hoàn Chỉnh (${completedBag.length})` : `Completed Bag (${completedBag.length})`}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {completedBag.map((iid, idx) => {
                      const it = index.itemsById.get(iid);
                      return it ? (
                        <button
                          key={`${iid}-bag-${idx}`}
                          type="button"
                          onClick={() => {
                            setArmedConsumable(null);
                            setArmedItemId(armedItemId === iid ? null : iid);
                          }}
                          title={`${lang === 'vi' ? it.viName : it.name} (${lang === 'vi' ? 'bấm để gắn' : 'click to equip'})`}
                          className={`p-0.5 rounded border bg-canvas cursor-pointer ${
                            armedItemId === iid ? 'border-amber-accent bg-amber-soft' : 'border-border-strong hover:border-amber-border'
                          }`}
                        >
                          <img src={it.icon} alt={it.name} decoding="async" className="w-6 h-6 rounded-sm object-cover" />
                        </button>
                      ) : null;
                    })}
                  </div>
                </div>
              )}

              {/* Mini Consumable Belt */}
              <div className="pt-1.5 border-t border-border/60 space-y-1">
                <div className="text-[9.5px] font-mono uppercase text-ink-muted">
                  {lang === 'vi' ? 'Vật Phẩm 1 Lần' : 'Consumables'}
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {CONSUMABLES_META.map((cm) => {
                    const Icon = CONSUMABLE_ICON[cm.id];
                    const active = cm.id === 'anvil' ? anvilOpen : armedConsumable === cm.id;
                    return (
                      <button
                        key={cm.id}
                        type="button"
                        draggable={cm.id !== 'anvil'}
                        onDragStart={
                          cm.id !== 'anvil'
                            ? (e) => e.dataTransfer.setData('application/x-tft-consumable', cm.id)
                            : undefined
                        }
                        onClick={() => {
                          if (cm.id === 'anvil') {
                            setAnvilOpen((v) => !v);
                            setArmedConsumable(null);
                          } else {
                            setArmedItemId(null);
                            setAnvilOpen(false);
                            setArmedConsumable(armedConsumable === cm.id ? null : cm.id);
                          }
                        }}
                        title={`${lang === 'vi' ? cm.nameVi : cm.nameEn}: ${lang === 'vi' ? cm.descVi : cm.descEn}`}
                        data-consumable={cm.id}
                        className={`p-1 rounded border flex flex-col items-center justify-center gap-0.5 text-[8px] font-mono cursor-pointer ${
                          active
                            ? 'border-amber-accent bg-amber-soft text-amber-accent'
                            : 'border-border bg-canvas text-ink-secondary hover:border-amber-border hover:text-ink'
                        }`}
                      >
                        <Icon className="w-3 h-3" strokeWidth={1.75} />
                        <span className="truncate w-full text-center leading-none">
                          {lang === 'vi' ? cm.shortVi : cm.shortEn}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {anvilOpen && (
                  <div className="rounded border border-amber-border/55 bg-canvas p-1.5 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <div className="inline-flex gap-0.5">
                        {(['component', 'combined', 'artifact'] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setAnvilTier(t)}
                            className={`text-[9px] font-mono px-1.5 py-0.5 rounded border cursor-pointer ${
                              anvilTier === t
                                ? 'border-amber-accent bg-amber-soft text-amber-accent'
                                : 'border-border text-ink-muted'
                            }`}
                          >
                            {t === 'component' ? (lang === 'vi' ? 'Mảnh' : 'Comp') : t === 'artifact' ? 'Ornn' : (lang === 'vi' ? 'Đồ' : 'Std')}
                          </button>
                        ))}
                      </div>
                      <button type="button" onClick={() => setAnvilOpen(false)} className="text-ink-muted cursor-pointer">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto">
                      {getAnvilPool(anvilTier, index).map((it) => (
                        <button
                          key={it.id}
                          type="button"
                          title={lang === 'vi' ? it.viName : it.name}
                          onClick={() => handlePickAnvilItem(it)}
                          className="p-0.5 rounded border border-border bg-surface hover:border-amber-accent cursor-pointer"
                        >
                          <img src={it.icon} alt={it.name} decoding="async" className="w-5 h-5 rounded-sm object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Compact Smart Slam */}
              <div className="pt-1.5 border-t border-border/60 space-y-1">
                <div className="text-[9.5px] font-mono uppercase text-amber-accent">
                  {lang === 'vi' ? 'Ghép Ngay & Đi Chợ' : 'Smart Slam & Carousel'}
                </div>
                {telemetry.slamReport.slams.length === 0 ? (
                  <p className="text-[10.5px] text-ink-muted leading-snug">
                    {lang === 'vi' ? telemetry.slamReport.holdAdviceVi : telemetry.slamReport.holdAdviceEn}
                  </p>
                ) : (
                  telemetry.slamReport.slams.slice(0, 2).map((s) => (
                    <div key={`${s.item.id}-${s.recipeIds.join('-')}`} className="rounded border border-border bg-canvas p-1.5 text-[10.5px] space-y-0.5">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <img src={s.item.icon} alt={s.item.name} decoding="async" className="w-4 h-4 rounded-sm object-cover shrink-0" />
                          <span className="font-semibold text-ink truncate">
                            {lang === 'vi' ? s.item.viName : s.item.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleQuickEquipSlam(s.item.id, s.targetUnitId)}
                          className="font-mono text-[9.5px] px-1.5 py-0.5 rounded border border-amber-border bg-amber-soft text-amber-accent cursor-pointer"
                        >
                          {lang === 'vi' ? 'Gắn' : 'Equip'}
                        </button>
                      </div>
                      {s.carouselTarget && (
                        <div className="text-[9.5px] font-mono text-ink-muted truncate">
                          {lang === 'vi' ? 'Đi chợ:' : 'Car:'} {s.carouselTarget.componentName} -&gt; {lang === 'vi' ? s.carouselTarget.resultItem.viName : s.carouselTarget.resultItem.name}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Traits & +1 Mốc */}
            <section className="rounded-lg border border-border bg-surface p-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[10px] font-mono uppercase tracking-wider text-ink-secondary">
                  {lang === 'vi' ? 'Tộc / Hệ' : 'Traits'}
                </h3>
                <span className="text-[9.5px] font-mono tabular-nums text-amber-accent">
                  {telemetry.activeTraits.filter((t) => t.active).length}
                </span>
              </div>

              {telemetry.activeTraits.length === 0 ? (
                <p className="text-[10.5px] text-ink-muted leading-snug">
                  {lang === 'vi' ? 'Chọn tướng ở khay dưới để kích hoạt Tộc/Hệ.' : 'Add units below to compute traits.'}
                </p>
              ) : (
                <div className="space-y-1 max-h-48 overflow-y-auto pr-0.5">
                  {telemetry.activeTraits.slice(0, 10).map((t) => {
                    const isFiltered = traitFilter === t.trait.id;
                    const excess = t.deadWeight ? t.count - t.reached : 0;
                    const ratio = t.nextMin ? `${t.count}/${t.nextMin}` : `${t.count}`;
                    const labelText = excess > 0
                      ? (lang === 'vi' ? `${ratio} · dư ${excess}` : `${ratio} · +${excess} extra`)
                      : ratio;
                    return (
                      <button
                        key={t.trait.id}
                        type="button"
                        onClick={() => setTraitFilter(isFiltered ? null : t.trait.id)}
                        className={`w-full flex items-center justify-between gap-1 px-1.5 py-1 rounded border text-left text-[10.5px] cursor-pointer ${
                          isFiltered
                            ? 'border-amber-accent bg-amber-soft/70'
                            : t.active
                              ? 'border-amber-border/55 bg-canvas'
                              : 'border-transparent bg-canvas/45 opacity-75'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <GameIcon src={t.trait.icon} alt={t.trait.name} size="xs" tierRing="border-border" />
                          <span className={`truncate ${t.active ? 'text-ink font-medium' : 'text-ink-secondary'}`}>
                            {lang === 'vi' ? t.trait.viName : t.trait.name}
                          </span>
                        </div>
                        <span className={`font-mono text-[9.5px] tabular-nums whitespace-nowrap ${t.active ? 'text-amber-accent font-semibold' : 'text-ink-muted'}`}>
                          {labelText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {telemetry.closers.length > 0 && (
                <div className="mt-2 pt-2 border-t border-border/60 space-y-1">
                  <div className="text-[9.5px] font-mono uppercase tracking-wider text-amber-accent">
                    {lang === 'vi' ? '+1 Mốc' : '+1 Closer'}
                  </div>
                  {telemetry.closers.slice(0, 2).map((c) => {
                    const traitNames = (lang === 'vi' ? c.closesTraitsVi : c.closesTraits).join(', ');
                    return (
                      <button
                        key={c.unit.id}
                        type="button"
                        onClick={() => handleQuickAddUnit(c.unit.id)}
                        className="w-full flex items-center justify-between gap-1.5 p-1 rounded border border-border bg-canvas hover:border-amber-border text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <GameIcon src={c.unit.icon} alt={c.unit.displayName} size="xs" tierRing="border-amber-border/60" />
                          <div className="min-w-0">
                            <div className="text-[10.5px] font-medium text-ink truncate">
                              {lang === 'vi' ? c.unit.viName : c.unit.displayName}
                            </div>
                            <div className="text-[9px] text-ink-muted truncate">+{traitNames}</div>
                          </div>
                        </div>
                        <Plus className="w-3 h-3 text-amber-accent shrink-0" strokeWidth={2} />
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </aside>

          {/* Center Arena: 5 Interest Pillars + 4x7 Hex Grid + 6 Presets + 9-Slot Bench */}
          <div className="builder-arena-center flex flex-col items-center gap-1.5 min-w-0 w-full">
            <div className="flex items-center gap-1.5 w-full justify-center">
              {/* 5 Visual Gold Interest Pillars (10g..50g+) hugging left edge of board */}
              <div
                aria-label="Gold interest pillars"
                title={
                  telemetry.maxInterest === 0
                    ? (lang === 'vi' ? 'Không lợi tức (Lõi)' : 'No interest')
                    : (lang === 'vi' ? `Lợi tức +${telemetry.econ.interest}g / tối đa +${telemetry.maxInterest}g` : `Interest +${telemetry.econ.interest}g / max +${telemetry.maxInterest}g`)
                }
                className="hidden sm:flex flex-col-reverse items-center gap-1 shrink-0 py-1 px-1 rounded border border-border bg-surface/80"
              >
                {Array.from({ length: 5 }).map((_, i) => {
                  const active = telemetry.econ.interest >= i + 1;
                  return (
                    <span
                      key={i}
                      className={`w-2.5 h-5 rounded-[2px] border transition-colors duration-150 ${
                        active
                          ? 'border-amber-accent bg-amber-accent/85'
                          : 'border-border-strong bg-canvas'
                      }`}
                    />
                  );
                })}
                <span className="font-mono text-[8.5px] tabular-nums text-amber-accent leading-none pt-0.5">
                  {maxPillars > 5 ? `C${maxPillars}` : '50g'}
                </span>
              </div>

              <div className="flex-1 min-w-0">
                <HexBoard
                  units={state.units}
                  ghostSlots={ghostSlots}
                  warnings={telemetry.warnings}
                  augments={state.augments}
                  augClassMap={augClassMap}
                  index={index}
                  lang={lang}
                  armedItemId={armedItemId}
                  armedConsumable={armedConsumable}
                  onCancelArm={() => {
                    setArmedItemId(null);
                    setArmedConsumable(null);
                  }}
                  onDropUnit={handleAddUnitAt}
                  onMoveHex={handleMoveHex}
                  onMoveBenchToHex={handleMoveBenchToHex}
                  onRemoveHex={handleRemoveHex}
                  onSetStar={handleSetStar}
                  onEquipItem={handleEquipItem}
                  onUnequipItem={handleUnequipItem}
                  onToggleRadiant={handleToggleRadiant}
                  onReforgeUnitItem={handleReforgeUnitItem}
                  onApplyConsumableToHex={handleApplyConsumableToHex}
                  onTransferItems={handleTransferItems}
                  onApplyPreset={(preset: PositioningPresetId) => {
                    commit((prev) => ({
                      ...prev,
                      units: applyPositioningPreset(preset, prev.units, index),
                    }));
                  }}
                  onInspectInCodex={onInspectInCodex}
                  onApplyStage={ghostSlots.length > 0 ? handleApplyStage : undefined}
                  stageNum={STAGE_LABELS[state.stage].num}
                />
              </div>
            </div>

            {/* 9-Slot TFT Bench + Sell Drop Zone */}
            <BenchBar
              bench={bench}
              index={index}
              lang={lang}
              copiesMap={telemetry.copiesMap}
              mergeCandidates={telemetry.mergeCandidates}
              sellSuggestion={telemetry.sellSuggestion}
              topRollOdds={telemetry.topRollOdds}
              contestedMode={contestedMode}
              armedConsumable={armedConsumable}
              onToggleContested={() => setContestedMode((v) => !v)}
              onDropToBench={handleDropToBench}
              onSellDrop={handleSellDrop}
              onClickBenchSlot={handleClickBenchSlot}
              onMerge={handleMerge}
              onApplySellSuggestion={handleApplySellSuggestion}
            />
          </div>

          {/* Far-Right Vertical Rail: HP Card + Utility Lights + 3 Augment Slots + Enemy Threats */}
          <aside className="space-y-2 min-w-0">
            {/* Prominent Player HP Card + Verdict */}
            <section className="rounded-lg border border-border bg-surface p-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-ink-secondary">
                  <Heart className="w-3 h-3 text-danger" strokeWidth={1.75} />
                  <span>{lang === 'vi' ? 'Máu & Nhịp' : 'HP & Verdict'}</span>
                </div>
                <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                  ~{telemetry.econ.livesLeft} {lang === 'vi' ? 'mạng' : 'lives'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center rounded border border-border bg-canvas">
                  <button
                    type="button"
                    aria-label="HP minus 5"
                    onClick={() => setMatch((m) => ({ ...m, hp: Math.max(0, m.hp - 5) }))}
                    className="px-2 py-0.5 font-mono text-xs text-ink-muted hover:text-danger cursor-pointer"
                  >
                    -
                  </button>
                  <span
                    className={`px-2 font-mono text-sm font-bold tabular-nums ${
                      match.hp < 30 ? 'text-danger' : match.hp <= 55 ? 'text-warn' : 'text-ink'
                    }`}
                  >
                    {match.hp} HP
                  </span>
                  <button
                    type="button"
                    aria-label="HP plus 5"
                    onClick={() => setMatch((m) => ({ ...m, hp: Math.min(150, m.hp + 5) }))}
                    className="px-2 py-0.5 font-mono text-xs text-ink-muted hover:text-ok cursor-pointer"
                  >
                    +
                  </button>
                </div>

                <span
                  data-verdict={telemetry.econ.verdict}
                  className={`font-mono text-[10px] font-semibold px-2 py-1 rounded border whitespace-nowrap ${verdictMeta.cls}`}
                >
                  {lang === 'vi' ? verdictMeta.vi : verdictMeta.en}
                </span>
              </div>

              <p className="text-[10px] text-ink-secondary leading-snug">
                {match.hp < 30
                  ? (lang === 'vi'
                      ? 'Quy tắc <30 HP: Ngừng ôm tiền, ghép sạch mảnh và ROLL MẠNH / ALL-IN giữ Top 4.'
                      : '<30 HP rule: Stop greeding interest, slam items, and ALL-IN for Top 4.')
                  : (lang === 'vi' ? telemetry.econ.reasonVi : telemetry.econ.reasonEn)}
              </p>
            </section>

            {/* 3 Functional Utility Lights */}
            <section className="rounded-lg border border-border bg-surface p-2 utility-grid-wrap">
              <div className="grid grid-cols-3 items-stretch gap-1">
                {utilBadges.map((u) => (
                  <button
                    key={u.key}
                    type="button"
                    onClick={() => {
                      if (!u.data.active) setUtilityHighlightIds(u.data.fixItemIds);
                    }}
                    title={u.data.active ? u.data.providers.join(', ') : `${u.full}`}
                    className={`px-1 py-1.5 rounded border text-[10px] font-mono whitespace-nowrap flex items-center justify-center cursor-pointer ${
                      u.data.active
                        ? 'border-ok/45 bg-ok-soft text-ok font-semibold'
                        : 'border-border bg-canvas text-ink-muted hover:border-amber-border hover:text-amber-accent'
                    }`}
                  >
                    <span className="utility-label-full">{u.full}</span>
                    <span className="utility-label-compact">{u.compact}</span>
                  </button>
                ))}
              </div>
            </section>

            {/* 3 Augment Slots w/ Round Cue, Smart-Fuzzy Picker & Augment Inspector */}
            <AugmentInspectorPanel
              augments={state.augments}
              augClassMap={augClassMap}
              index={index}
              lang={lang}
              stage={match.stage}
              round={match.round}
              onSetAugmentAt={handleSetAugmentAt}
              onRemoveAugmentAt={handleRemoveAugmentAt}
              onClaimGold={(g) => {
                setMatch((m) => ({ ...m, gold: Math.min(200, m.gold + g) }));
                toast.success(`+${g}g`);
              }}
              onClaimHp={(hp) => {
                setMatch((m) => ({ ...m, hp: Math.min(150, m.hp + hp) }));
                toast.success(`+${hp} HP`);
              }}
              onClaimXp={handleClaimXp}
            />

            {/* Augment Balance Warning (non-blocking) */}
            {(telemetry.augmentBalance.warningVi || telemetry.augmentBalance.warningEn) && (
              <div className="rounded border border-warn/40 bg-warn-soft/55 px-2 py-1 text-[10px] text-warn leading-snug">
                {lang === 'vi' ? telemetry.augmentBalance.warningVi : telemetry.augmentBalance.warningEn}
              </div>
            )}

            {/* Enemy Scouting / Counter Threat Chips */}
            <section className="rounded-lg border border-border bg-surface p-2 space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-ink-secondary">
                {lang === 'vi' ? 'Soi Bài & Khắc Chế' : 'Scout & Counter'}
              </div>
              <div className="flex flex-wrap gap-1">
                {ENEMY_THREAT_CHIPS.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    disabled={state.units.length === 0}
                    onClick={() => {
                      const plan = planCounterPositioning(ch.id, state.units, index, lang);
                      commit((prev) => ({ ...prev, units: plan.nextUnits }));
                      toast.success(lang === 'vi' ? plan.summaryVi : plan.summaryEn);
                    }}
                    className="font-mono text-[9.5px] px-1.5 py-0.5 rounded border border-border bg-canvas text-ink-secondary hover:border-amber-border hover:text-amber-accent disabled:opacity-40 cursor-pointer"
                  >
                    {lang === 'vi' ? ch.vi : ch.en}
                  </button>
                ))}
              </div>
            </section>

            {/* Unlock / Catalyst Alert (only when relevant) */}
            {(lockedUnits.length > 0 || catalystUnits.length > 0) && (
              <section className="rounded-lg border border-amber-border/45 bg-surface p-2 space-y-1 max-h-28 overflow-y-auto">
                {lockedUnits.map((c) => (
                  <div key={c.id} className="text-[10px] leading-snug">
                    <span className="inline-flex items-center gap-0.5 font-semibold text-amber-accent mr-1">
                      <Lock className="w-2.5 h-2.5" strokeWidth={1.75} />
                      {lang === 'vi' ? c.viName : c.displayName}:
                    </span>
                    <span className="text-ink-secondary">{lang === 'vi' ? c.unlock?.questVi : c.unlock?.quest}</span>
                  </div>
                ))}
                {catalystUnits.map((c) => (
                  <div key={`cat-${c.id}`} className="text-[10px] text-ink-secondary">
                    <Sparkles className="w-2.5 h-2.5 text-amber-accent inline mr-1" strokeWidth={1.75} />
                    {lang === 'vi' ? c.viName : c.displayName} -&gt; {c.unlocksUnits?.map((u) => (lang === 'vi' ? u.viName : u.name)).join(', ')}
                  </div>
                ))}
              </section>
            )}
          </aside>
        </div>

        {/* Bottom TFT Shop / Econ Dock */}
        <ShopEconDock
          index={index}
          lang={lang}
          density={density}
          level={state.level}
          match={match}
          econ={telemetry.econ}
          traitFilter={traitFilter}
          onClearTraitFilter={() => setTraitFilter(null)}
          utilityHighlightIds={utilityHighlightIds}
          onClearUtilityHighlight={() => setUtilityHighlightIds([])}
          armedItemId={armedItemId}
          matchedPlaybooks={telemetry.matchedPlaybooks}
          allPlaybooks={SET19_PLAYBOOKS}
          activePlaybookId={activePlaybookId}
          onTogglePlaybook={(id) => setActivePlaybookId((prev) => (prev === id ? null : id))}
          onChangeGold={(g) => setMatch((m) => ({ ...m, gold: g }))}
          onActionRoll={() => setMatch((m) => ({ ...m, gold: Math.max(0, m.gold - 2) }))}
          onActionBuyXp={handleBuyXp}
          onQuickPlus5g={() => setMatch((m) => ({ ...m, gold: Math.min(200, m.gold + 5) }))}
          onQuickAddUnit={handleQuickAddUnit}
          onClickItem={(item) => {
            if (item.tier === 'component') handleAddComponent(item.id);
            else {
              setArmedConsumable(null);
              setArmedItemId((prev) => (prev === item.id ? null : item.id));
            }
          }}
          onClickAugment={(aid) => {
            const emptyIdx = [0, 1, 2].find((i) => !state.augments[i]);
            if (emptyIdx === undefined) {
              toast.info(lang === 'vi' ? 'Đã đủ 3 lõi.' : 'All 3 augment slots filled.');
              return;
            }
            handleSetAugmentAt(emptyIdx, aid);
          }}
        />
      </div>

      {/* Floating Challenger Coach Bubble (supports free-text Enemy Counter + VOD screenshot hook) */}
      <BuilderCoachBubble
        context={coachCtx}
        lang={lang}
        isDemoMode={isDemoMode}
        boardFingerprint={`${state.stage}-${state.level}-${match.hp}-${match.gold}-${state.units.map((u) => `${u.unitId}:${u.star}:${u.itemIds.join(',')}`).join('|')}`}
        onApplyLayout={(nextUnits) => {
          commit((prev) => ({ ...prev, units: nextUnits }));
          toast.success(lang === 'vi' ? 'Đã áp dụng xếp bài khắc chế' : 'Applied counter positioning');
        }}
      />
    </div>
  );
}
