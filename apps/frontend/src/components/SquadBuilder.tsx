import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BookMarked, Plus, Share2, Trash2, Undo2 } from 'lucide-react';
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
  XP_TO_NEXT,
  applyRoundOutcome,
  calcMaxInterest,
  createInitialMatchState,
  evaluateEconVerdict,
  type MatchState,
  type RoundEntry,
} from '../builder/econEngine';
import { recommendSlams } from '../builder/itemSlamEngine';
import { applyPositioningPreset, type PositioningPresetId } from '../builder/positioningEngine';
import { computeRollOdds } from '../builder/rollOddsEngine';
import { SET19_PLAYBOOKS, matchPlaybooks } from '../builder/set19Playbooks';
import { BenchBar } from './BenchBar';
import { BuilderCoachBubble } from './BuilderCoachBubble';
import { BuilderTray } from './BuilderTray';
import { HexBoard } from './HexBoard';
import { ItemSlamPanel } from './ItemSlamPanel';
import { MatchTelemetryBar } from './MatchTelemetryBar';
import { PlaybookStrip } from './PlaybookStrip';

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

function loadMatchMode(): boolean {
  try {
    return window.localStorage.getItem(MATCH_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

function loadMatchState(): MatchState {
  try {
    const raw = window.localStorage.getItem(MATCH_STATE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as MatchState;
      if (p && typeof p.hp === 'number' && typeof p.gold === 'number') return p;
    }
  } catch {
    // ignore
  }
  return createInitialMatchState();
}

function normalizeBench(raw?: Array<BenchUnit | null>): Array<BenchUnit | null> {
  if (!raw || raw.length === 0) return createEmptyBench();
  const out = createEmptyBench();
  for (let i = 0; i < 9; i++) out[i] = raw[i] ?? null;
  return out;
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
  const [matchMode, setMatchMode] = useState<boolean>(loadMatchMode);
  const [match, setMatch] = useState<MatchState>(loadMatchState);
  const [contestedMode, setContestedMode] = useState(false);
  const [activePlaybookId, setActivePlaybookId] = useState<string | null>(null);
  const [armedItemId, setArmedItemId] = useState<string | null>(null);
  const [traitFilter, setTraitFilter] = useState<string | null>(null);
  const [utilityHighlightIds, setUtilityHighlightIds] = useState<string[]>([]);

  const undoStackRef = useRef<BuilderSnapshot[]>([]);
  const stateRef = useRef<BuilderSnapshot>(state);
  stateRef.current = state;
  const [undoCount, setUndoCount] = useState(0);

  const index = useMemo(() => (data ? buildBuilderIndex(data) : null), [data]);
  const augClassMap = useMemo(() => (data ? buildAugmentClassMap(data) : new Map()), [data]);
  const bench = useMemo(() => normalizeBench(state.bench), [state.bench]);

  useEffect(() => {
    try { window.localStorage.setItem(BUILDER_DENSITY_KEY, density); } catch { /* ignore */ }
  }, [density]);
  useEffect(() => {
    try { window.localStorage.setItem(MATCH_MODE_KEY, matchMode ? '1' : '0'); } catch { /* ignore */ }
  }, [matchMode]);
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

  const telemetry = useMemo(() => {
    if (!index) return null;
    const activeTraits = computeActiveTraits(state.units, index);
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
    const hasTwoStarCarry = state.units.some((u) => (u.star ?? 1) >= 2 && (u.itemIds.length >= 2 || u.unitId === selectedPb?.carryId));
    const hasPair = Array.from(copiesMap.values()).some((c) => c.isPair);
    const isRerollLine = Boolean(selectedPb && (selectedPb.id.includes('hyperpop') || selectedPb.id.includes('beach_pop')));
    const targetLevel = Math.max(state.level, STAGE_LABELS[state.stage].defaultLevel);
    const econ = evaluateEconVerdict(match, state.level, maxInterest, targetLevel, hasTwoStarCarry, hasPair, isRerollLine, lang);
    const sellSuggestion = suggestBenchSellForInterest(match.gold, maxInterest, state.units, bench, selectedPb, index, lang);

    // Top chase unit for Roll Odds: prefer active pair/near-3*, else playbook carry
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
    let bonusHpHint: number | null = null;
    for (const aid of state.augments) {
      const h = augClassMap.get(aid)?.bonusHpHint;
      if (h) {
        bonusHpHint = h;
        break;
      }
    }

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
      bonusHpHint,
    };
  }, [index, augClassMap, state, bench, match, contestedMode, activePlaybookId, lang]);

  const handleDropUnit = useCallback(
    (unitId: string, row: number, col: number) => {
      if (!index || !index.unitsById.has(unitId)) return;
      commit((prev) => {
        const existing = prev.units.find((u) => u.row === row && u.col === col);
        if (existing) {
          return {
            ...prev,
            units: prev.units.map((u) => (u.row === row && u.col === col ? { ...u, unitId, star: 1, itemIds: [] } : u)),
          };
        }
        if (prev.units.length >= 10) {
          toast.error(lang === 'vi' ? 'Bàn cờ tối đa 10 tướng' : 'Board capped at 10 units');
          return prev;
        }
        const nextUnits: HexUnit[] = [...prev.units, { unitId, row, col, star: 1, itemIds: [] }];
        return { ...prev, level: Math.max(prev.level, Math.min(10, nextUnits.length)), units: nextUnits };
      });
    },
    [index, commit, lang],
  );

  const handleQuickAddUnit = useCallback(
    (unitId: string) => {
      if (!index) return;
      const unit = index.unitsById.get(unitId);
      if (!unit) return;
      commit((prev) => {
        if (prev.units.length < prev.level && prev.units.length < 10) {
          const slot = findAutoHex(unit, prev.units);
          if (!slot) return prev;
          const nextUnits: HexUnit[] = [...prev.units, { unitId, row: slot.row, col: slot.col, star: 1, itemIds: [] }];
          return { ...prev, units: nextUnits };
        }
        if (matchMode) {
          const curBench = normalizeBench(prev.bench);
          const emptyIdx = curBench.findIndex((x) => x === null);
          if (emptyIdx >= 0) {
            curBench[emptyIdx] = { unitId, star: 1, itemIds: [] };
            return { ...prev, bench: curBench };
          }
          toast.error(lang === 'vi' ? 'Hàng chờ đã đầy (9/9)' : 'Bench is full (9/9)');
          return prev;
        }
        if (prev.units.length >= 10) {
          toast.error(lang === 'vi' ? 'Bàn cờ tối đa 10 tướng' : 'Board capped at 10 units');
          return prev;
        }
        const slot = findAutoHex(unit, prev.units);
        if (!slot) return prev;
        const nextUnits: HexUnit[] = [...prev.units, { unitId, row: slot.row, col: slot.col, star: 1, itemIds: [] }];
        return { ...prev, level: Math.max(prev.level, Math.min(10, nextUnits.length)), units: nextUnits };
      });
    },
    [index, commit, matchMode, lang],
  );

  const handleMoveHex = useCallback(
    (fr: number, fc: number, tr: number, tc: number) => {
      if (fr === tr && fc === tc) return;
      commit((prev) => {
        const src = prev.units.find((u) => u.row === fr && u.col === fc);
        if (!src) return prev;
        const dst = prev.units.find((u) => u.row === tr && u.col === tc);
        return {
          ...prev,
          units: prev.units.map((u) => {
            if (u.row === fr && u.col === fc) return { ...u, row: tr, col: tc };
            if (dst && u.row === tr && u.col === tc) return { ...u, row: fr, col: fc };
            return u;
          }),
        };
      });
    },
    [commit],
  );

  const handleMoveBenchToHex = useCallback(
    (benchIdx: number, row: number, col: number) => {
      commit((prev) => {
        const curBench = normalizeBench(prev.bench);
        const b = curBench[benchIdx];
        if (!b) return prev;
        const existing = prev.units.find((u) => u.row === row && u.col === col);
        if (existing) {
          curBench[benchIdx] = { unitId: existing.unitId, star: existing.star ?? 1, itemIds: [...existing.itemIds] };
          return {
            ...prev,
            bench: curBench,
            units: prev.units.map((u) =>
              u.row === row && u.col === col ? { unitId: b.unitId, star: b.star, itemIds: [...b.itemIds], row, col } : u,
            ),
          };
        }
        curBench[benchIdx] = null;
        return {
          ...prev,
          bench: curBench,
          level: Math.max(prev.level, Math.min(10, prev.units.length + 1)),
          units: [...prev.units, { unitId: b.unitId, star: b.star, itemIds: [...b.itemIds], row, col }],
        };
      });
    },
    [commit],
  );

  const handleDropToBench = useCallback(
    (benchIdx: number, data: { unitId?: string; fromBoard?: string; fromBench?: number }) => {
      commit((prev) => {
        const curBench = normalizeBench(prev.bench);
        if (data.fromBoard) {
          const [fr, fc] = data.fromBoard.split(',').map(Number);
          const bUnit = prev.units.find((u) => u.row === fr && u.col === fc);
          if (!bUnit) return prev;
          const prevBenchSlot = curBench[benchIdx];
          curBench[benchIdx] = { unitId: bUnit.unitId, star: bUnit.star ?? 1, itemIds: [...bUnit.itemIds] };
          const nextUnits = prevBenchSlot
            ? prev.units.map((u) =>
                u.row === fr && u.col === fc
                  ? { unitId: prevBenchSlot.unitId, star: prevBenchSlot.star, itemIds: [...prevBenchSlot.itemIds], row: fr, col: fc }
                  : u,
              )
            : prev.units.filter((u) => !(u.row === fr && u.col === fc));
          return { ...prev, units: nextUnits, bench: curBench };
        }
        if (data.fromBench !== undefined && data.fromBench !== benchIdx) {
          const tmp = curBench[benchIdx];
          curBench[benchIdx] = curBench[data.fromBench];
          curBench[data.fromBench] = tmp;
          return { ...prev, bench: curBench };
        }
        if (data.unitId && index?.unitsById.has(data.unitId)) {
          curBench[benchIdx] = { unitId: data.unitId, star: 1, itemIds: [] };
          return { ...prev, bench: curBench };
        }
        return prev;
      });
    },
    [commit, index],
  );

  const handleSellDrop = useCallback(
    (data: { fromBoard?: string; fromBench?: number }) => {
      if (!index) return;
      commit((prev) => {
        if (data.fromBoard) {
          const [fr, fc] = data.fromBoard.split(',').map(Number);
          const u = prev.units.find((x) => x.row === fr && x.col === fc);
          if (!u) return prev;
          const meta = index.unitsById.get(u.unitId);
          const refund = meta ? sellUnitGold(meta.cost, u.star ?? 1) : 1;
          setMatch((m) => ({ ...m, gold: Math.min(200, m.gold + refund) }));
          toast.success(lang === 'vi' ? `Đã bán +${refund}g` : `Sold +${refund}g`);
          return { ...prev, units: prev.units.filter((x) => !(x.row === fr && x.col === fc)) };
        }
        if (data.fromBench !== undefined) {
          const curBench = normalizeBench(prev.bench);
          const b = curBench[data.fromBench];
          if (!b) return prev;
          const meta = index.unitsById.get(b.unitId);
          const refund = meta ? sellUnitGold(meta.cost, b.star) : 1;
          curBench[data.fromBench] = null;
          setMatch((m) => ({ ...m, gold: Math.min(200, m.gold + refund) }));
          toast.success(lang === 'vi' ? `Đã bán +${refund}g` : `Sold +${refund}g`);
          return { ...prev, bench: curBench };
        }
        return prev;
      });
    },
    [index, commit, lang],
  );

  const handleMerge = useCallback(
    (cand: MergeCandidate) => {
      if (!index) return;
      commit((prev) => {
        const res = mergeThreeCopies(prev.units, normalizeBench(prev.bench), cand.unitId, cand.star, index);
        const u = index.unitsById.get(cand.unitId);
        toast.success(
          lang === 'vi'
            ? `Đã gộp ${u?.viName ?? cand.unitId} lên ${cand.targetStar}★`
            : `Merged ${u?.displayName ?? cand.unitId} to ${cand.targetStar}★`,
        );
        return { ...prev, units: res.units, bench: res.bench };
      });
    },
    [index, commit, lang],
  );

  const handleApplySellSuggestion = useCallback(
    (sug: BenchSellSuggestion) => {
      commit((prev) => {
        const curBench = normalizeBench(prev.bench);
        for (const i of sug.sellIndices) curBench[i] = null;
        return { ...prev, bench: curBench };
      });
      setMatch((m) => ({ ...m, gold: Math.min(200, m.gold + sug.totalGold) }));
      toast.success(
        lang === 'vi'
          ? `Đã bán +${sug.totalGold}g chạm mốc lợi tức +${sug.newInterest}g`
          : `Sold +${sug.totalGold}g for +${sug.newInterest}g interest`,
      );
    },
    [commit, lang],
  );

  const handleRemoveHex = useCallback(
    (row: number, col: number) => {
      commit((prev) => ({ ...prev, units: prev.units.filter((u) => !(u.row === row && u.col === col)) }));
    },
    [commit],
  );

  const handleSetStar = useCallback(
    (row: number, col: number, star: 1 | 2 | 3 | 4) => {
      commit((prev) => ({
        ...prev,
        units: prev.units.map((u) => (u.row === row && u.col === col ? { ...u, star } : u)),
      }));
    },
    [commit],
  );

  const handleEquipItem = useCallback(
    (row: number, col: number, itemId: string) => {
      if (!index) return;
      commit((prev) => {
        const target = prev.units.find((u) => u.row === row && u.col === col);
        if (!target) return prev;
        const unit = index.unitsById.get(target.unitId);
        const item = index.itemsById.get(itemId);
        if (!unit || !item) return prev;
        const check = canEquipItem(unit, item, target.itemIds, index);
        if (!check.ok) {
          toast.error(lang === 'vi' ? check.reasonVi : check.reasonEn);
          return prev;
        }
        setArmedItemId(null);
        return {
          ...prev,
          units: prev.units.map((u) => (u.row === row && u.col === col ? { ...u, itemIds: [...u.itemIds, itemId] } : u)),
        };
      });
    },
    [index, commit, lang],
  );

  const handleUnequipItem = useCallback(
    (row: number, col: number, itemIdx: number) => {
      commit((prev) => ({
        ...prev,
        units: prev.units.map((u) => {
          if (u.row !== row || u.col !== col) return u;
          const copy = [...u.itemIds];
          copy.splice(itemIdx, 1);
          return { ...u, itemIds: copy };
        }),
      }));
    },
    [commit],
  );

  const handleTransferItems = useCallback(
    (fr: number, fc: number, tr: number, tc: number) => {
      if (!index) return;
      commit((prev) => {
        const src = prev.units.find((u) => u.row === fr && u.col === fc);
        const dst = prev.units.find((u) => u.row === tr && u.col === tc);
        if (!src || !dst) return prev;
        const dstUnit = index.unitsById.get(dst.unitId);
        if (!dstUnit) return prev;
        const moved: string[] = [...dst.itemIds];
        const kept: string[] = [];
        for (const iid of src.itemIds) {
          const it = index.itemsById.get(iid);
          if (!it) continue;
          const check = canEquipItem(dstUnit, it, moved, index);
          if (check.ok) moved.push(iid);
          else kept.push(iid);
        }
        toast.success(lang === 'vi' ? 'Đã chuyển trang bị' : 'Items transferred');
        return {
          ...prev,
          units: prev.units.map((u) => {
            if (u.row === fr && u.col === fc) return { ...u, itemIds: kept };
            if (u.row === tr && u.col === tc) return { ...u, itemIds: moved };
            return u;
          }),
        };
      });
    },
    [index, commit, lang],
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
      commit((prev) => {
        const target =
          (targetUnitId ? prev.units.find((u) => u.unitId === targetUnitId && u.itemIds.length < 3) : null) ??
          prev.units.find((u) => u.itemIds.length < 3);
        if (!target) {
          toast.error(lang === 'vi' ? 'Đặt tướng lên bàn trước khi gắn đồ' : 'Place a unit first to equip');
          return prev;
        }
        const item = index.itemsById.get(itemId);
        const unit = index.unitsById.get(target.unitId);
        if (!item || !unit) return prev;
        const check = canEquipItem(unit, item, target.itemIds, index);
        if (!check.ok) {
          toast.error(lang === 'vi' ? check.reasonVi : check.reasonEn);
          return prev;
        }
        const remaining = [...prev.heldComponents];
        for (const cid of item.componentIds) {
          const idx = remaining.indexOf(cid);
          if (idx >= 0) remaining.splice(idx, 1);
        }
        return {
          ...prev,
          heldComponents: remaining,
          units: prev.units.map((u) =>
            u.row === target.row && u.col === target.col ? { ...u, itemIds: [...u.itemIds, itemId] } : u,
          ),
        };
      });
    },
    [index, commit, lang],
  );

  const handleApplyPlaybookStage = useCallback(
    (pbId?: string) => {
      const targetId = pbId ?? activePlaybookId ?? telemetry?.matchedPlaybooks[0]?.playbook.id;
      const pb = SET19_PLAYBOOKS.find((p) => p.id === targetId);
      if (!pb) return;
      const st = pb.stages[state.stage];
      const nextUnits: HexUnit[] = st.units.map((s) => ({
        unitId: s.unitId,
        row: s.row,
        col: s.col,
        star: s.star ?? (state.stage === 'stage2' ? 1 : 2),
        itemIds: [...(s.items ?? [])],
      }));
      commit((prev) => ({
        ...prev,
        level: Math.max(STAGE_LABELS[prev.stage].defaultLevel, Math.min(10, nextUnits.length)),
        units: nextUnits,
      }));
      setActivePlaybookId(pb.id);
    },
    [activePlaybookId, telemetry, state.stage, commit],
  );

  const handleApplyPreset = useCallback(
    (preset: PositioningPresetId) => {
      if (!index) return;
      commit((prev) => ({ ...prev, units: applyPositioningPreset(preset, prev.units, index) }));
    },
    [index, commit],
  );

  const handleWin = useCallback(() => {
    if (!telemetry) return;
    const summary = state.units.slice(0, 3).map((u) => index?.unitsById.get(u.unitId)?.displayName ?? u.unitId).join(', ');
    const { nextState, nextLevel } = applyRoundOutcome(match, 'win', 0, telemetry.maxInterest, state.level, summary, state.units, bench);
    setMatch(nextState);
    const stageKey: StageKey = nextState.stage <= 2 ? 'stage2' : nextState.stage === 3 ? 'stage3' : nextState.stage === 4 ? 'stage4' : 'stage5';
    onChange({ ...state, stage: stageKey, level: nextLevel });
  }, [telemetry, match, state, bench, index, onChange]);

  const handleLoss = useCallback(
    (dmg: number) => {
      if (!telemetry) return;
      const summary = state.units.slice(0, 3).map((u) => index?.unitsById.get(u.unitId)?.displayName ?? u.unitId).join(', ');
      const { nextState, nextLevel } = applyRoundOutcome(match, 'loss', dmg, telemetry.maxInterest, state.level, summary, state.units, bench);
      setMatch(nextState);
      const stageKey: StageKey = nextState.stage <= 2 ? 'stage2' : nextState.stage === 3 ? 'stage3' : nextState.stage === 4 ? 'stage4' : 'stage5';
      onChange({ ...state, stage: stageKey, level: nextLevel });
    },
    [telemetry, match, state, bench, index, onChange],
  );

  const handleActionRoll = useCallback(() => {
    setMatch((m) => (m.gold >= 2 ? { ...m, gold: m.gold - 2 } : m));
  }, []);

  const handleActionBuyXp = useCallback(() => {
    setMatch((m) => {
      if (m.gold < 4 || state.level >= 10) return m;
      let nextXp = m.xp + 4;
      let nextLv = state.level;
      while (nextLv < 10 && XP_TO_NEXT[nextLv] && nextXp >= XP_TO_NEXT[nextLv]) {
        nextXp -= XP_TO_NEXT[nextLv];
        nextLv++;
      }
      if (nextLv !== state.level) onChange({ ...state, level: nextLv });
      return { ...m, gold: m.gold - 4, xp: nextXp };
    });
  }, [state, onChange]);

  const handleRevertToRound = useCallback(
    (entry: RoundEntry) => {
      setMatch((m) => ({
        stage: entry.stage,
        round: entry.round,
        hp: entry.hp,
        gold: entry.gold,
        xp: entry.xp,
        streak: entry.streak,
        history: m.history.filter((h) => !(h.stage > entry.stage || (h.stage === entry.stage && h.round >= entry.round))),
      }));
      if (entry.snapshotUnits) {
        onChange({ ...state, level: entry.level, units: entry.snapshotUnits, bench: entry.snapshotBench ?? bench });
      }
    },
    [state, bench, onChange],
  );

  const handleShare = useCallback(() => {
    const hash = encodeBoardHash(state);
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, '', hash);
    if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(url).catch(() => {});
    toast.success(lang === 'vi' ? 'Đã tạo & sao chép link bàn cờ' : 'Board link copied to URL');
  }, [state, lang]);

  if (!index || !telemetry) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-xs text-ink-muted">
        Loading Set 19 Builder...
      </div>
    );
  }

  const activePbObj = activePlaybookId ? SET19_PLAYBOOKS.find((p) => p.id === activePlaybookId) ?? null : null;
  const ghostSlots = activePbObj ? activePbObj.stages[state.stage].units : [];
  const boardFingerprint = `${state.stage}|${state.level}|${match.gold}|${match.hp}|${state.units.map((u) => `${u.unitId}:${u.star ?? 1}@${u.row}${u.col}:${u.itemIds.join(',')}`).join(';')}|${state.heldComponents.join(',')}`;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto py-2.5 pb-16">
      <div className="builder-shell flex flex-col gap-[clamp(8px,1vh,14px)]">
        {/* Top Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-surface">
          <div className="flex flex-wrap items-center gap-1.5">
            <div role="group" aria-label="Stage" className="inline-flex rounded border border-border bg-canvas p-0.5">
              {STAGES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onChange({ ...state, stage: st, level: Math.max(state.level, STAGE_LABELS[st].defaultLevel) })}
                  className={`font-mono text-[11px] px-2 py-0.5 rounded cursor-pointer ${
                    state.stage === st ? 'bg-amber-soft text-amber-accent font-semibold' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {lang === 'vi' ? STAGE_LABELS[st].vi : `S${STAGE_LABELS[st].num}`}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMatchMode((v) => !v)}
              aria-pressed={matchMode}
              className={`inline-flex items-center gap-1 h-7 px-2 rounded border text-[11px] font-mono cursor-pointer ${
                matchMode
                  ? 'border-amber-border bg-amber-soft text-amber-accent font-semibold'
                  : 'border-border bg-canvas text-ink-secondary hover:text-ink'
              }`}
            >
              <BookMarked className="w-3 h-3" strokeWidth={1.75} />
              <span>{lang === 'vi' ? 'Sổ Ván Đấu' : 'Match Mode'}</span>
            </button>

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
                commit({ ...state, units: [], bench: createEmptyBench(), heldComponents: [], augments: [] });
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

            <div role="group" aria-label="Builder density" className="inline-flex rounded border border-border bg-canvas p-0.5">
              <button
                type="button"
                onClick={() => setDensity('basic')}
                className={`font-mono text-[11px] px-2 py-0.5 rounded cursor-pointer ${
                  density === 'basic' ? 'bg-elevated text-ink font-semibold' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {lang === 'vi' ? 'Cơ Bản' : 'Basic'}
              </button>
              <button
                type="button"
                onClick={() => setDensity('pro')}
                className={`font-mono text-[11px] px-2 py-0.5 rounded cursor-pointer ${
                  density === 'pro' ? 'bg-amber-soft text-amber-accent font-semibold' : 'text-ink-muted hover:text-ink'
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

        {/* Progressive Disclosure: Self-Play Match Telemetry Strip */}
        {matchMode && (
          <MatchTelemetryBar
            match={match}
            level={state.level}
            econ={telemetry.econ}
            bonusHpHint={telemetry.bonusHpHint}
            lang={lang}
            onChangeHp={(hp) => setMatch((m) => ({ ...m, hp }))}
            onChangeGold={(gold) => setMatch((m) => ({ ...m, gold }))}
            onActionRoll={handleActionRoll}
            onActionBuyXp={handleActionBuyXp}
            onWin={handleWin}
            onLoss={handleLoss}
            onRevertToRound={handleRevertToRound}
            onResetMatch={() => setMatch(createInitialMatchState())}
          />
        )}

        {/* Fluid 3-Column Arena */}
        <div className="builder-arena">
          {/* Left: Traits + unambiguous excess badge + +1 Moc (100% VI localized) */}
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
              <div className="space-y-1 max-h-[290px] overflow-y-auto pr-0.5">
                {telemetry.activeTraits.map((item) => {
                  const extra = item.count - item.reached;
                  return (
                    <button
                      key={item.trait.id}
                      type="button"
                      onClick={() =>
                        setTraitFilter((prev) => (prev === item.trait.name ? null : item.trait.name))
                      }
                      title={lang === 'vi' ? item.effectTextVi : item.effectTextEn}
                      className={`w-full flex items-center justify-between gap-1.5 px-1.5 py-1 rounded border text-left text-[11px] cursor-pointer ${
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
                      <span className={`font-mono text-[10px] tabular-nums shrink-0 ${item.active ? 'text-amber-accent font-semibold' : 'text-ink-muted'}`}>
                        {item.count}{item.nextMin ? `/${item.nextMin}` : ''}
                        {item.deadWeight ? (
                          <span className="text-warn font-normal">
                            {lang === 'vi' ? ` · dư ${extra}` : ` · +${extra} extra`}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* +1 Moc Strip with clean separation & 100% VI trait names */}
            {state.units.length >= 2 && telemetry.closers.length > 0 && (
              <div className="mt-3 pt-2.5 border-t border-border/60 space-y-1">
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
                        +{(lang === 'vi' ? cl.closesTraitsVi : cl.closesTraits).join(', ')}
                      </div>
                    </div>
                    <Plus className="w-3 h-3 text-amber-accent shrink-0" strokeWidth={1.75} />
                  </button>
                ))}
              </div>
            )}
          </aside>

          {/* Center: Fluid 4x7 Hex Grid + optional 9-slot Bench */}
          <section className="builder-arena-center rounded-lg border border-border bg-surface p-2 sm:p-3 min-w-0 space-y-2">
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
              onMoveBenchToHex={handleMoveBenchToHex}
              onRemoveHex={handleRemoveHex}
              onSetStar={handleSetStar}
              onEquipItem={handleEquipItem}
              onUnequipItem={handleUnequipItem}
              onTransferItems={handleTransferItems}
              onApplyPreset={handleApplyPreset}
              onInspectInCodex={onInspectInCodex}
              onApplyStage={activePbObj ? () => handleApplyPlaybookStage(activePbObj.id) : undefined}
              stageNum={STAGE_LABELS[state.stage].num}
            />

            {matchMode && (
              <BenchBar
                bench={bench}
                index={index}
                lang={lang}
                copiesMap={telemetry.copiesMap}
                mergeCandidates={telemetry.mergeCandidates}
                sellSuggestion={telemetry.sellSuggestion}
                topRollOdds={telemetry.topRollOdds}
                contestedMode={contestedMode}
                onToggleContested={() => setContestedMode((v) => !v)}
                onDropToBench={handleDropToBench}
                onSellDrop={handleSellDrop}
                onClickBenchSlot={(idx) => {
                  const slot = bench[idx];
                  if (!slot) return;
                  const meta = index.unitsById.get(slot.unitId);
                  if (!meta) return;
                  if (state.units.length < state.level) {
                    const free = findAutoHex(meta, state.units);
                    if (free) handleMoveBenchToHex(idx, free.row, free.col);
                  }
                }}
                onMerge={handleMerge}
                onApplySellSuggestion={handleApplySellSuggestion}
              />
            )}
          </section>

          {/* Right: Utility, My Components & Smart Slam */}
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

        {/* Fluid Bottom Dual-Tray */}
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
          onClickAugment={(augId) => {
            if (state.augments.includes(augId) || state.augments.length >= 3) return;
            commit({ ...state, augments: [...state.augments, augId] });
          }}
        />
      </div>

      <BuilderCoachBubble
        context={{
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
          matchMode,
          match,
          econ: telemetry.econ,
          sellSuggestion: telemetry.sellSuggestion,
          topRollOdds: telemetry.topRollOdds,
          augmentBalance: telemetry.augmentBalance,
          index,
        }}
        lang={lang}
        isDemoMode={isDemoMode}
        boardFingerprint={boardFingerprint}
        onApplyLayout={(nextUnits) => {
          commit((prev) => ({ ...prev, units: nextUnits }));
          toast.success(lang === 'vi' ? 'Đã áp dụng xếp bài khắc chế' : 'Applied counter positioning');
        }}
      />
    </div>
  );
}
