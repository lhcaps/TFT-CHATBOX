import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Copy, Hammer, Heart, LockOpen, Magnet, Plus, Sparkles, Wand2, X } from 'lucide-react';
import { toast } from 'sonner';
import type { UiLang } from '../../../domain/entities/tft';
import type { EncounterId } from '../../../domain/entities/encounter';
import type { Set19FullData, Set19ItemFull } from '../../../infrastructure/loaders/set19FullLoader';
import { loadMetaSnapshot, type ChallengerMetaSnapshot } from '../../../infrastructure/loaders/metaSnapshotLoader';
import { analyzeAugmentBalance, buildAugmentClassMap } from '../../../domain/rules/augmentClassifier';
import { evaluateAllUnlocks } from '../../../domain/rules/unlockEngine';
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
} from '../../../domain/rules/benchEngine';
import {
  STAGE_LABELS,
  buildBuilderIndex,
  calcAutoExtraTeamSlots,
  canEquipItem,
  checkPositioning,
  computeActiveTraits,
  equipOrCombineItemOnUnit,
  findAutoHex,
  findBreakpointClosers,
  findChallengerFlexPartners,
  scanBoardUtility,
  type BuilderDensity,
  type BuilderSnapshot,
  type HexUnit,
  type StageKey,
} from '../../../domain/rules/boardRules';
import { encodeBoardHash } from '../../../infrastructure/storage/boardCodec';
import {
  CONSUMABLES_META,
  applyDuplicator,
  applyMagneticRemover,
  applyReforgerItem,
  getAnvilPool,
  splitItemsToShelves,
  type ConsumableKind,
} from '../../../domain/rules/consumablesEngine';
import {
  XP_TO_NEXT,
  applyNonPvpRound,
  applyRoundOutcome,
  calcMaxHp,
  calcMaxInterest,
  createCleanMatchState,
  evaluateEconVerdict,
  type MatchState,
} from '../../../domain/rules/econEngine';
import { getEncounterMeta } from '../../../domain/rules/encounterEngine';
import { evaluateSpatulaDecision, recommendSlams } from '../../../domain/rules/itemSlamEngine';
import {
  ENEMY_THREAT_CHIPS,
  applyPositioningPreset,
  planCounterPositioning,
  type PositioningPresetId,
} from '../../../domain/rules/positioningEngine';
import { computeRollOdds } from '../../../domain/rules/rollOddsEngine';
import { SET19_PLAYBOOKS, matchPlaybooks } from '../../../domain/rules/set19Playbooks';
import { hasOpenDismissableLayer } from '../../shared/hooks/useDismissableLayer';
import { Badge } from '../../shared/ui/badge';
import { Button } from '../../shared/ui/button';
import { Popover } from '../../shared/ui/popover';
import { TabsList, TabsTrigger } from '../../shared/ui/tabs';
import { AugmentInspectorPanel } from './AugmentInspectorPanel';
import { BenchBar } from './BenchBar';
import { GameIcon } from '../../shared/GameIcon';
import { HexBoard, type ItemMovePayload } from './HexBoard';
import { ShopEconDock } from './ShopEconDock';
import { StageTimelineBar } from './StageTimelineBar';

const BuilderCoachBubble = lazy(() =>
  import('./BuilderCoachBubble').then((m) => ({ default: m.BuilderCoachBubble })),
);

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
      const p = JSON.parse(raw) as Partial<MatchState>;
      if (p && typeof p.hp === 'number' && typeof p.gold === 'number' && Number.isFinite(p.hp) && Number.isFinite(p.gold)) {
        return {
          stage: typeof p.stage === 'number' ? Math.max(2, Math.min(7, p.stage)) : 2,
          round: typeof p.round === 'number' ? Math.max(1, Math.min(7, p.round)) : 1,
          hp: Math.max(0, Math.min(150, p.hp)),
          gold: Math.max(0, Math.min(200, p.gold)),
          xp: typeof p.xp === 'number' ? Math.max(0, p.xp) : 0,
          streak: typeof p.streak === 'number' ? p.streak : 0,
          encounterId: p.encounterId ?? 'standard',
          history: Array.isArray(p.history) ? p.history : [],
        };
      }
    }
  } catch { /* Corrupted JSON falls back cleanly to 0g clean slate */ }
  return createCleanMatchState().match;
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
  onInspectInCodex,
}: SquadBuilderProps) {
  const [density, setDensity] = useState<BuilderDensity>(loadDensity);
  const [match, setMatch] = useState<MatchState>(loadMatchState);
  const [vn2Snapshot, setVn2Snapshot] = useState<ChallengerMetaSnapshot | null>(null);
  const [lossOpen, setLossOpen] = useState(false);
  const [contestedMode, setContestedMode] = useState(false);
  const [activePlaybookId, setActivePlaybookId] = useState<string | null>(null);
  const [armedItemId, setArmedItemId] = useState<string | null>(null);
  const [armedShelfComp, setArmedShelfComp] = useState<{ compId: string; shelfIdx: number } | null>(null);
  const [armedConsumable, setArmedConsumable] = useState<ConsumableKind | null>(null);
  const [anvilOpen, setAnvilOpen] = useState(false);
  const [anvilTier, setAnvilTier] = useState<'component' | 'combined' | 'artifact'>('combined');
  const [golemPickerOpen, setGolemPickerOpen] = useState(false);
  const [traitFilter, setTraitFilter] = useState<string | null>(null);
  const [utilityHighlightIds, setUtilityHighlightIds] = useState<string[]>([]);
  const [rightTab, setRightTab] = useState<'slam' | 'scout' | 'unlock'>('slam');
  const [coachOpen, setCoachOpen] = useState(false);
  const [coachDirty, setCoachDirty] = useState(false);
  const [dismissEpoch, setDismissEpoch] = useState(0);

  const anvilBtnRef = useRef<HTMLButtonElement | null>(null);
  const golemBtnRef = useRef<HTMLButtonElement | null>(null);
  const undoStackRef = useRef<Array<{ builder: BuilderSnapshot; match: MatchState }>>([]);
  const stateRef = useRef<BuilderSnapshot>(state);
  stateRef.current = state;
  const matchRef = useRef<MatchState>(match);
  matchRef.current = match;
  // Zero hover re-renders: store hovered Board/Bench unit strictly in refs!
  const hoveredHexRef = useRef<{ row: number; col: number } | null>(null);
  const hoveredBenchRef = useRef<number | null>(null);
  const handleHoverHex = useCallback((coord: { row: number; col: number } | null) => {
    hoveredHexRef.current = coord;
  }, []);
  const handleHoverBench = useCallback((idx: number | null) => {
    hoveredBenchRef.current = idx;
  }, []);
  const buyXpRef = useRef<() => void>(() => {});
  const sellDropRef = useRef<(d: { fromBoard?: string; fromBench?: number }) => void>(() => {});
  const winOrAdvanceRef = useRef<() => void>(() => {});
  const setHoverStarRef = useRef<(star: 1 | 2 | 3 | 4) => void>(() => {});
  const [undoCount, setUndoCount] = useState(0);

  const index = useMemo(() => (data ? buildBuilderIndex(data) : null), [data]);
  const augClassMap = useMemo(() => (data ? buildAugmentClassMap(data) : new Map()), [data]);
  const bench = useMemo(() => normalizeBench(state.bench), [state.bench]);
  const completedBag = useMemo(() => state.completedItemBag ?? [], [state.completedItemBag]);

  useEffect(() => {
    void loadMetaSnapshot().then((snap) => setVn2Snapshot(snap));
  }, []);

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
      undoStackRef.current = [...undoStackRef.current.slice(-14), { builder: prev, match: matchRef.current }];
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
    stateRef.current = prev.builder;
    matchRef.current = prev.match;
    setUndoCount(undoStackRef.current.length);
    setMatch(prev.match);
    onChange(prev.builder);
  }, [onChange]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (inInput) return;
        e.preventDefault();
        handleUndo();
        return;
      }
      if (e.key === 'Escape') {
        // LIFO: let top-most registered popover/drawer consume Escape first
        if (hasOpenDismissableLayer()) return;
        setArmedItemId(null);
        setArmedShelfComp(null);
        setArmedConsumable(null);
        return;
      }
      if (inInput || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'f') {
        e.preventDefault();
        buyXpRef.current();
      } else if (k === 'd') {
        e.preventDefault();
        setMatch((m) => (m.gold >= 2 ? { ...m, gold: m.gold - 2 } : m));
      } else if (k === 'e') {
        if (hoveredHexRef.current) {
          e.preventDefault();
          const { row, col } = hoveredHexRef.current;
          hoveredHexRef.current = null;
          sellDropRef.current({ fromBoard: `${row},${col}` });
        } else if (hoveredBenchRef.current !== null) {
          e.preventDefault();
          const idx = hoveredBenchRef.current;
          hoveredBenchRef.current = null;
          sellDropRef.current({ fromBench: idx });
        }
      } else if (k === '1' || k === '2' || k === '3' || k === '4') {
        if (hoveredHexRef.current || hoveredBenchRef.current !== null) {
          e.preventDefault();
          setHoverStarRef.current(Number(k) as 1 | 2 | 3 | 4);
        }
      } else if (k === 'w') {
        e.preventDefault();
        winOrAdvanceRef.current();
      } else if (k === 'l') {
        e.preventDefault();
        setLossOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo]);

  const telemetry = useMemo(() => {
    if (!index) return null;
    const golemEmblems = state.golemEmblems ?? [];
    const activeTraits = computeActiveTraits(state.units, index, state.augments, augClassMap, golemEmblems);
    const warnings = checkPositioning(state.units, index);
    const { closers, excessTraits } = findBreakpointClosers(state.units, activeTraits, state.level, index);
    const utility = scanBoardUtility(state.units, index);
    const matchedPlaybooks = matchPlaybooks(state.units, state.heldComponents, index, golemEmblems);
    const selectedPb =
      SET19_PLAYBOOKS.find((p) => p.id === activePlaybookId) ?? matchedPlaybooks[0]?.playbook ?? null;
    const encounterId: EncounterId = match.encounterId ?? state.encounterId ?? 'standard';
    const encMeta = getEncounterMeta(encounterId);
    const maxHp = Math.max(match.hp, calcMaxHp(state.augments, augClassMap));
    const autoExtraSlots = calcAutoExtraTeamSlots(state.units, completedBag, state.augments, index);
    const effectiveTeamCap = state.level + autoExtraSlots + (state.manualExtraSlots ?? 0);
    const slamReport = recommendSlams(state.heldComponents, state.units, selectedPb, utility, state.stage, index, lang, vn2Snapshot);
    const spatulaVerdict = evaluateSpatulaDecision({
      heldComponents: state.heldComponents,
      activeTraits,
      encounterId,
      stage: match.stage,
      hp: match.hp,
      index,
    });
    const flexPartners = findChallengerFlexPartners(state.units, vn2Snapshot, index, lang, 2);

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

    const unlockedUnitIds = state.unlockedUnitIds ?? [];
    const unlockEval = evaluateAllUnlocks({
      units: state.units,
      bench,
      level: state.level,
      match,
      activeTraits,
      unlockedUnitIds,
      index,
      lang,
    });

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
          unlockInfo: unlockEval.byUnitId.get(rollTargetId) ?? null,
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
      unlockEval,
      encounterId,
      encMeta,
      maxHp,
      golemEmblems,
      autoExtraSlots,
      effectiveTeamCap,
      spatulaVerdict,
      flexPartners,
    };
  }, [index, augClassMap, state, bench, match, contestedMode, activePlaybookId, lang, vn2Snapshot]);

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
      const cap =
        prev.level +
        calcAutoExtraTeamSlots(prev.units, prev.completedItemBag ?? [], prev.augments, index) +
        (prev.manualExtraSlots ?? 0);
      const existing = prev.units.find((u) => u.row === row && u.col === col);
      const rest = prev.units.filter((u) => !(u.row === row && u.col === col));
      if (!existing && prev.units.length >= cap) {
        toast.info(lang === 'vi' ? `Đủ trần (${cap}).` : `Board cap (${cap}) reached.`);
        return prev;
      }
      // Item conservation: route replaced unit's items back into shelves
      const shelves =
        existing && existing.itemIds.length > 0
          ? splitItemsToShelves(existing.itemIds, prev.completedItemBag ?? [], prev.heldComponents, index)
          : { completedBag: prev.completedItemBag ?? [], heldComponents: prev.heldComponents };
      return {
        ...prev,
        units: [...rest, { unitId, row, col, star: 1, itemIds: [] }],
        completedItemBag: shelves.completedBag,
        heldComponents: shelves.heldComponents,
      };
    });
  };

  const handleQuickAddToBench = (unitId: string) => {
    if (!index) return;
    const unit = index.unitsById.get(unitId);
    if (!unit) return;
    commit((prev) => {
      const curBench = normalizeBench(prev.bench);
      const emptyB = curBench.findIndex((b) => b === null);
      if (emptyB >= 0) {
        curBench[emptyB] = { unitId, star: 1, itemIds: [] };
        toast.info(lang === 'vi' ? `Đã đưa ${unit.viName} xuống Hàng Chờ` : `Sent ${unit.displayName} to Bench`);
        return { ...prev, bench: curBench };
      }
      toast.info(lang === 'vi' ? 'Hàng chờ đã đầy (9/9).' : 'Bench is full (9/9).');
      return prev;
    });
  };

  const handleQuickAddUnit = (unitId: string) => {
    if (!index) return;
    const unit = index.unitsById.get(unitId);
    if (!unit) return;
    commit((prev) => {
      const cap =
        prev.level +
        calcAutoExtraTeamSlots(prev.units, prev.completedItemBag ?? [], prev.augments, index) +
        (prev.manualExtraSlots ?? 0);
      const curBench = normalizeBench(prev.bench);
      const pos = prev.units.length < cap ? findAutoHex(unit, prev.units) : null;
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
    if (!index) return;
    commit((prev) => {
      const cap =
        prev.level +
        calcAutoExtraTeamSlots(prev.units, prev.completedItemBag ?? [], prev.augments, index) +
        (prev.manualExtraSlots ?? 0);
      const curBench = normalizeBench(prev.bench);
      const bUnit = curBench[benchIdx];
      if (!bUnit) return prev;
      const dst = prev.units.find((u) => u.row === row && u.col === col);
      if (!dst && prev.units.length >= cap) {
        toast.info(lang === 'vi' ? `Đủ trần (${cap}).` : `Board cap (${cap}) reached.`);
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

  const handleMoveEquippedItem = (
    payload: ItemMovePayload,
    target: { kind: 'board'; row: number; col: number } | { kind: 'bench'; benchIdx: number },
  ) => {
    if (!index) return;
    const item = index.itemsById.get(payload.itemId);
    if (!item) return;

    commit((prev) => {
      const nextUnits = prev.units.map((u) => ({ ...u, itemIds: [...u.itemIds] }));
      const nextBench = normalizeBench(prev.bench).map((b) => (b ? { ...b, itemIds: [...b.itemIds] } : null));

      if (payload.fromKind === 'board' && target.kind === 'board' && payload.row === target.row && payload.col === target.col) {
        return prev;
      }
      if (payload.fromKind === 'bench' && target.kind === 'bench' && payload.benchIdx === target.benchIdx) {
        return prev;
      }

      // Check destination capacity & unique/emblem guard first
      if (target.kind === 'board') {
        const dst = nextUnits.find((u) => u.row === target.row && u.col === target.col);
        const dstMeta = dst ? index.unitsById.get(dst.unitId) : null;
        if (!dst || !dstMeta) return prev;
        const check = canEquipItem(dstMeta, item, dst.itemIds, index);
        if (!check.ok) {
          toast.warning(lang === 'vi' ? check.reasonVi : check.reasonEn);
          return prev;
        }
        dst.itemIds.push(payload.itemId);
      } else {
        const dst = nextBench[target.benchIdx];
        const dstMeta = dst ? index.unitsById.get(dst.unitId) : null;
        if (!dst || !dstMeta) return prev;
        const check = canEquipItem(dstMeta, item, dst.itemIds, index);
        if (!check.ok) {
          toast.warning(lang === 'vi' ? check.reasonVi : check.reasonEn);
          return prev;
        }
        dst.itemIds.push(payload.itemId);
      }

      // Remove from source ONLY
      if (payload.fromKind === 'board' && payload.row !== undefined && payload.col !== undefined) {
        const src = nextUnits.find((u) => u.row === payload.row && u.col === payload.col);
        if (!src || src.itemIds[payload.itemIdx] !== payload.itemId) return prev;
        src.itemIds.splice(payload.itemIdx, 1);
      } else if (payload.fromKind === 'bench' && payload.benchIdx !== undefined) {
        const src = nextBench[payload.benchIdx];
        if (!src || src.itemIds[payload.itemIdx] !== payload.itemId) return prev;
        src.itemIds.splice(payload.itemIdx, 1);
      }

      toast.success(
        lang === 'vi' ? `Đã chuyển ${item.viName}` : `Moved ${item.name}`,
      );
      return { ...prev, units: nextUnits, bench: nextBench };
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
      const res = equipOrCombineItemOnUnit(unitMeta, target.itemIds, itemId, index);
      if (!res.ok) {
        toast.warning(lang === 'vi' ? res.reasonVi : res.reasonEn);
        return prev;
      }
      const nextBag = [...(prev.completedItemBag ?? [])];
      const nextComps = [...prev.heldComponents];
      if (armedShelfComp && armedShelfComp.compId === itemId) {
        nextComps.splice(armedShelfComp.shelfIdx, 1);
      } else {
        const bagIdx = nextBag.indexOf(itemId);
        if (bagIdx >= 0 && armedItemId === itemId) nextBag.splice(bagIdx, 1);
      }
      if (res.combinedItem) {
        toast.success(
          lang === 'vi'
            ? `Đã tự ghép ${res.combinedItem.viName}`
            : `Combined ${res.combinedItem.name}`,
        );
      }
      return {
        ...prev,
        heldComponents: nextComps,
        completedItemBag: nextBag,
        units: prev.units.map((u) =>
          u.row === row && u.col === col ? { ...u, itemIds: res.nextItemIds } : u,
        ),
      };
    });
    setArmedItemId(null);
    setArmedShelfComp(null);
  };

  const handleEquipShelfComponent = (row: number, col: number, compId: string, shelfIdx: number) => {
    if (!index) return;
    commit((prev) => {
      const target = prev.units.find((u) => u.row === row && u.col === col);
      if (!target) return prev;
      const unitMeta = index.unitsById.get(target.unitId);
      if (!unitMeta) return prev;
      const res = equipOrCombineItemOnUnit(unitMeta, target.itemIds, compId, index);
      if (!res.ok) {
        toast.warning(lang === 'vi' ? res.reasonVi : res.reasonEn);
        return prev;
      }
      const nextComps = prev.heldComponents.filter((_, i) => i !== shelfIdx);
      if (res.combinedItem) {
        toast.success(
          lang === 'vi'
            ? `Đã tự ghép ${res.combinedItem.viName}`
            : `Combined ${res.combinedItem.name}`,
        );
      }
      return {
        ...prev,
        heldComponents: nextComps,
        units: prev.units.map((u) =>
          u.row === row && u.col === col ? { ...u, itemIds: res.nextItemIds } : u,
        ),
      };
    });
  };

  const handleMoveHexToBench = (row: number, col: number) => {
    commit((prev) => {
      const src = prev.units.find((u) => u.row === row && u.col === col);
      if (!src) return prev;
      const curBench = normalizeBench(prev.bench);
      const emptyB = curBench.findIndex((b) => b === null);
      if (emptyB < 0) {
        toast.info(lang === 'vi' ? 'Hàng chờ đã đầy (9/9).' : 'Bench is full (9/9).');
        return prev;
      }
      curBench[emptyB] = { unitId: src.unitId, star: src.star ?? 1, itemIds: src.itemIds };
      return {
        ...prev,
        units: prev.units.filter((u) => !(u.row === row && u.col === col)),
        bench: curBench,
      };
    });
  };

  const handleMoveBenchToBoard = (benchIdx: number) => {
    if (!index) return;
    commit((prev) => {
      const curBench = normalizeBench(prev.bench);
      const b = curBench[benchIdx];
      if (!b) return prev;
      const unit = index.unitsById.get(b.unitId);
      if (!unit) return prev;
      const cap =
        prev.level +
        calcAutoExtraTeamSlots(prev.units, prev.completedItemBag ?? [], prev.augments, index) +
        (prev.manualExtraSlots ?? 0);
      if (prev.units.length >= cap) {
        toast.info(lang === 'vi' ? `Đủ trần bàn (${cap}).` : `Board cap (${cap}) reached.`);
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
          u.row === row && u.col === col ? { ...u, itemIds: u.itemIds.filter((_, i) => i !== itemIdx) } : u,
        ),
      };
    });
  };

  const handleUnequipBenchItem = (benchIdx: number, itemIdx: number) => {
    if (!index) return;
    commit((prev) => {
      const curBench = normalizeBench(prev.bench);
      const tgt = curBench[benchIdx];
      if (!tgt || !tgt.itemIds[itemIdx]) return prev;
      const removed = tgt.itemIds[itemIdx];
      const shelves = splitItemsToShelves([removed], prev.completedItemBag ?? [], prev.heldComponents, index);
      curBench[benchIdx] = { ...tgt, itemIds: tgt.itemIds.filter((_, i) => i !== itemIdx) };
      return { ...prev, bench: curBench, completedItemBag: shelves.completedBag, heldComponents: shelves.heldComponents };
    });
  };

  const handleToggleRadiant = (row: number, col: number, itemIdx: number) => {
    if (!index) return;
    commit((prev) => {
      const tgt = prev.units.find((u) => u.row === row && u.col === col);
      if (!tgt || !tgt.itemIds[itemIdx]) return prev;
      const unitMeta = index.unitsById.get(tgt.unitId);
      const curId = tgt.itemIds[itemIdx];
      const nextId = index.standardToRadiantMap.get(curId) ?? index.radiantToStandardMap.get(curId);
      const nextMeta = nextId ? index.itemsById.get(nextId) : null;
      if (!nextId || !nextMeta || !unitMeta) return prev;
      const others = tgt.itemIds.filter((_, i) => i !== itemIdx);
      const check = canEquipItem(unitMeta, nextMeta, others, index);
      if (!check.ok) {
        toast.warning(lang === 'vi' ? check.reasonVi : check.reasonEn);
        return prev;
      }
      return {
        ...prev,
        units: prev.units.map((u) =>
          u.row === row && u.col === col ? { ...u, itemIds: u.itemIds.map((x, i) => (i === itemIdx ? nextId : x)) } : u,
        ),
      };
    });
  };

  const handleReforgeUnitItem = (row: number, col: number, itemIdx: number, replacementId: string | null) => {
    if (!index) return;
    commit((prev) => {
      const tgt = prev.units.find((u) => u.row === row && u.col === col);
      if (!tgt || !tgt.itemIds[itemIdx]) return prev;
      const unitMeta = index.unitsById.get(tgt.unitId);
      const others = tgt.itemIds.filter((_, i) => i !== itemIdx);
      const nextItem = applyReforgerItem(tgt.itemIds[itemIdx], replacementId, index, Math.random, unitMeta, others);
      if (!nextItem) return prev;
      return {
        ...prev,
        units: prev.units.map((u) =>
          u.row === row && u.col === col ? { ...u, itemIds: u.itemIds.map((x, i) => (i === itemIdx ? nextItem.id : x)) } : u,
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
      if (res.removedCount > 0) {
        commit({
          ...stateRef.current,
          units: res.units,
          bench: res.bench,
          completedItemBag: res.completedBag,
          heldComponents: res.heldComponents,
        });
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
      if (!res.ok) toast.warning(res.reason);
      else commit({ ...stateRef.current, bench: res.bench });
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
    setRightTab('slam');
    commit((prev) => {
      if (prev.heldComponents.length >= 8) return prev;
      return { ...prev, heldComponents: [...prev.heldComponents, compId] };
    });
  };

  const handleQuickEquipSlam = (itemId: string, targetUnitId: string | null) => {
    if (!index) return;
    const item = index.itemsById.get(itemId);
    if (!item) return;
    commit((prev) => {
      const tgt = (targetUnitId ? prev.units.find((u) => u.unitId === targetUnitId) : null) ?? prev.units[0];
      if (!tgt) return prev;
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
    d: {
      unitId?: string;
      itemId?: string;
      shelfComponent?: { compId: string; shelfIdx: number };
      fromBoard?: string;
      fromBench?: number;
      consumable?: ConsumableKind;
      itemMove?: ItemMovePayload;
    },
  ) => {
    if (!index) return;
    if (d.shelfComponent || d.itemId) {
      commit((prev) => {
        const curBench = normalizeBench(prev.bench);
        const dst = curBench[benchIdx];
        const dstMeta = dst ? index.unitsById.get(dst.unitId) : null;
        if (!dst || !dstMeta) return prev;
        const incomingId = d.shelfComponent?.compId ?? d.itemId!;
        const res = equipOrCombineItemOnUnit(dstMeta, dst.itemIds, incomingId, index);
        if (!res.ok) {
          toast.warning(lang === 'vi' ? res.reasonVi : res.reasonEn);
          return prev;
        }
        const nextComps = d.shelfComponent
          ? prev.heldComponents.filter((_, i) => i !== d.shelfComponent!.shelfIdx)
          : prev.heldComponents;
        if (res.combinedItem) {
          toast.success(
            lang === 'vi' ? `Đã tự ghép ${res.combinedItem.viName}` : `Combined ${res.combinedItem.name}`,
          );
        }
        curBench[benchIdx] = { ...dst, itemIds: res.nextItemIds };
        return { ...prev, bench: curBench, heldComponents: nextComps };
      });
      return;
    }
    if (d.itemMove) {
      handleMoveEquippedItem(d.itemMove, { kind: 'bench', benchIdx });
      return;
    }
    if (d.consumable && d.consumable !== 'anvil') {
      const bSlot = bench[benchIdx];
      if (!bSlot) return;
      if (d.consumable === 'magnetic_remover') {
        const res = applyMagneticRemover(state.units, bench, { kind: 'bench', benchIdx }, completedBag, state.heldComponents, index);
        if (res.removedCount > 0) {
          commit({ ...state, units: res.units, bench: res.bench, completedItemBag: res.completedBag, heldComponents: res.heldComponents });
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
        const prevSlot = curBench[benchIdx];
        const shelves =
          prevSlot && prevSlot.itemIds.length > 0
            ? splitItemsToShelves(prevSlot.itemIds, prev.completedItemBag ?? [], prev.heldComponents, index)
            : { completedBag: prev.completedItemBag ?? [], heldComponents: prev.heldComponents };
        curBench[benchIdx] = { unitId: d.unitId, star: 1, itemIds: [] };
        return { ...prev, bench: curBench, completedItemBag: shelves.completedBag, heldComponents: shelves.heldComponents };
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
      const cap =
        prev.level +
        calcAutoExtraTeamSlots(prev.units, prev.completedItemBag ?? [], prev.augments, index) +
        (prev.manualExtraSlots ?? 0);
      const curBench = normalizeBench(prev.bench);
      if (prev.units.length >= cap) return prev;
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
    if (earned > 0) setMatch((m) => ({ ...m, gold: Math.min(200, m.gold + earned) }));
  };

  const handleMerge = (cand: MergeCandidate) => {
    if (!index) return;
    commit((prev) => {
      const res = mergeThreeCopies(prev.units, normalizeBench(prev.bench), cand.unitId, cand.star, index);
      const shelves = res.overflowItems.length > 0
        ? splitItemsToShelves(res.overflowItems, prev.completedItemBag ?? [], prev.heldComponents, index)
        : { completedBag: prev.completedItemBag ?? [], heldComponents: prev.heldComponents };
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
    commit((prev) => ({ ...prev, bench: normalizeBench(prev.bench).map((b, i) => (idxSet.has(i) ? null : b)) }));
    setMatch((m) => ({ ...m, gold: Math.min(200, m.gold + sugg.totalGold) }));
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
  };

  const handleRecordOutcome = (outcome: 'win' | 'loss', dmg: number) => {
    if (!telemetry) return;
    const summary = state.units.map((u) => index?.unitsById.get(u.unitId)?.displayName ?? u.unitId).slice(0, 4).join(', ');
    const { nextState, nextLevel } = applyRoundOutcome(match, outcome, dmg, telemetry.maxInterest, state.level, summary, state.units, bench);
    const stageKey = (`stage${Math.min(5, Math.max(2, nextState.stage))}`) as StageKey;
    setMatch(nextState);
    if (nextLevel !== state.level || stageKey !== state.stage) {
      commit((prev) => ({ ...prev, level: nextLevel, stage: stageKey }));
    }
  };

  const handleAdvanceNonPvp = (phase: 'carousel' | 'pve') => {
    if (!telemetry) return;
    const summary = state.units.map((u) => index?.unitsById.get(u.unitId)?.displayName ?? u.unitId).slice(0, 4).join(', ');
    const { nextState, nextLevel, goldGained } = applyNonPvpRound(
      match,
      phase,
      telemetry.maxInterest,
      state.level,
      telemetry.encounterId,
      summary,
      state.units,
      bench,
    );
    const stageKey = (`stage${Math.min(5, Math.max(2, nextState.stage))}`) as StageKey;
    setMatch(nextState);
    if (nextLevel !== state.level || stageKey !== state.stage) {
      commit((prev) => ({ ...prev, level: nextLevel, stage: stageKey }));
    }
    if (phase === 'pve' && goldGained > 0) {
      toast.success(lang === 'vi' ? `Qua quái: +${goldGained}g · +2 XP` : `Cleared PvE: +${goldGained}g · +2 XP`);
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

  buyXpRef.current = handleBuyXp;
  sellDropRef.current = handleSellDrop;
  setHoverStarRef.current = (targetStar: 1 | 2 | 3 | 4) => {
    if (!index) return;
    if (hoveredHexRef.current) {
      const { row, col } = hoveredHexRef.current;
      commit((prev) => {
        const tgt = prev.units.find((u) => u.row === row && u.col === col);
        const meta = tgt ? index.unitsById.get(tgt.unitId) : null;
        if (!tgt || !meta) return prev;
        if (targetStar === 4 && meta.cost > 2) return prev;
        return {
          ...prev,
          units: prev.units.map((u) => (u.row === row && u.col === col ? { ...u, star: targetStar } : u)),
        };
      });
    } else if (hoveredBenchRef.current !== null) {
      const bIdx = hoveredBenchRef.current;
      commit((prev) => {
        const curBench = normalizeBench(prev.bench);
        const b = curBench[bIdx];
        const meta = b ? index.unitsById.get(b.unitId) : null;
        if (!b || !meta) return prev;
        if (targetStar === 4 && meta.cost > 2) return prev;
        curBench[bIdx] = { ...b, star: targetStar };
        return { ...prev, bench: curBench };
      });
    }
  };
  winOrAdvanceRef.current = () => {
    if (match.round === 4 && match.stage <= 6) handleAdvanceNonPvp('carousel');
    else if (match.round === 7) handleAdvanceNonPvp('pve');
    else handleRecordOutcome('win', 0);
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
    if (item.tier === 'component') handleAddComponent(item.id);
    else {
      commit((prev) => ({ ...prev, completedItemBag: [...(prev.completedItemBag ?? []), item.id].slice(-24) }));
    }
    setAnvilOpen(false);
  };

  // Dragging an equipped item onto the Left Item Shelf unequips it cleanly into Completed Item Bag
  const handleDropOnLeftItemRack = (e: React.DragEvent) => {
    e.preventDefault();
    const itemMoveRaw = e.dataTransfer.getData('hexline/item-move');
    if (itemMoveRaw) {
      try {
        const p = JSON.parse(itemMoveRaw) as ItemMovePayload;
        if (p.fromKind === 'board' && p.row !== undefined && p.col !== undefined) {
          handleUnequipItem(p.row, p.col, p.itemIdx);
        } else if (p.fromKind === 'bench' && p.benchIdx !== undefined) {
          handleUnequipBenchItem(p.benchIdx, p.itemIdx);
        }
        return;
      } catch { /* ignore */ }
    }
    const iid = e.dataTransfer.getData('application/x-tft-item');
    if (iid && index?.itemsById.get(iid)?.tier === 'component') handleAddComponent(iid);
  };

  const handleToggleUnlocked = useCallback(
    (unitId: string) => {
      commit((prev) => {
        const cur = new Set(prev.unlockedUnitIds ?? []);
        if (cur.has(unitId)) cur.delete(unitId);
        else cur.add(unitId);
        return { ...prev, unlockedUnitIds: Array.from(cur) };
      });
    },
    [commit],
  );

  if (!data || !index || !telemetry) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 ui-text-sm text-ink-muted font-mono">
        {lang === 'vi' ? 'Đang tải dữ liệu Set 19...' : 'Loading Set 19 dataset...'}
      </div>
    );
  }

  const ghostSlots =
    activePlaybookId && telemetry.selectedPb ? telemetry.selectedPb.stages[state.stage].units : [];
  const verdictMeta = VERDICT_META[telemetry.econ.verdict] ?? VERDICT_META.SAVE;
  const maxPillars = Math.max(5, Math.min(10, telemetry.maxInterest));
  const hpZone: 'healthy' | 'caution' | 'danger' =
    match.hp > 60 ? 'healthy' : match.hp >= 35 ? 'caution' : 'danger';
  const hpBarCls =
    hpZone === 'healthy' ? 'bg-ok' : hpZone === 'caution' ? 'bg-warn' : 'bg-danger';
  const hpTextCls =
    hpZone === 'healthy' ? 'text-ok' : hpZone === 'caution' ? 'text-warn' : 'text-danger';
  const hpCardBorder = hpZone === 'danger' ? 'border-danger/65' : 'border-border';
  const hpPct = Math.max(0, Math.min(100, (match.hp / Math.max(100, telemetry.maxHp)) * 100));
  const hpMilestone = telemetry.encMeta.hpMilestone ?? null;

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
    completedItemBag: completedBag,
    augments: state.augments,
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
    <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden bg-canvas">
      <div className="builder-shell builder-viewport-shell">
        {/* Top Stage/Round Timeline + Single Coach Toggle */}
        <StageTimelineBar
          stageKey={state.stage}
          match={match}
          encounterId={telemetry.encounterId}
          spatulaVerdict={telemetry.spatulaVerdict}
          density={density}
          undoCount={undoCount}
          coachOpen={coachOpen}
          coachDirty={coachDirty}
          lossOpenExternal={lossOpen}
          onLossOpenChange={setLossOpen}
          lang={lang}
          onSelectEncounter={(eid) => {
            setMatch((m) => ({ ...m, encounterId: eid }));
            commit((prev) => ({ ...prev, encounterId: eid }));
          }}
          onSelectStage={handleSelectStage}
          onJumpRound={handleJumpRound}
          onRecordWin={() => handleRecordOutcome('win', 0)}
          onRecordLoss={(dmg) => handleRecordOutcome('loss', dmg)}
          onAdvanceNonPvp={handleAdvanceNonPvp}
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
            const clean = createCleanMatchState();
            undoStackRef.current = [...undoStackRef.current.slice(-14), { builder: stateRef.current, match: matchRef.current }];
            setUndoCount(undoStackRef.current.length);
            stateRef.current = clean.builder;
            matchRef.current = clean.match;
            setMatch(clean.match);
            onChange(clean.builder);
            setActivePlaybookId(null);
            setContestedMode(false);
            setArmedItemId(null);
            setArmedShelfComp(null);
            setArmedConsumable(null);
            setAnvilOpen(false);
            setGolemPickerOpen(false);
            setLossOpen(false);
            setCoachOpen(false);
            setTraitFilter(null);
            setUtilityHighlightIds([]);
            setDismissEpoch((n) => n + 1);
            try {
              window.localStorage.setItem(BUILDER_STORAGE_KEY, JSON.stringify(clean.builder));
              window.localStorage.setItem(MATCH_STATE_KEY, JSON.stringify(clean.match));
            } catch { /* ignore */ }
            window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
            toast.success(lang === 'vi' ? 'Đã đặt lại ván sạch (0g · 100 HP · Ctrl+Z hoàn tác)' : 'Match reset to 0g clean slate (Ctrl+Z to undo)');
          }}
          onToggleCoach={() => {
            setCoachOpen((v) => !v);
            setCoachDirty(false);
          }}
        />

        {/* Balanced 3-Column Arena (flex-1 min-h-0) */}
        <div className="builder-arena">
          {/* LEFT RAIL: Unified Item Rack (shrink-0) + Traits & +1 Mốc (flex-1 scroll) */}
          <aside className="flex flex-col gap-2 min-w-0 min-h-0">
            <section
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDropOnLeftItemRack}
              className="shrink-0 rounded-lg border border-border bg-surface p-2 space-y-2"
            >
              <div className="flex items-center justify-between">
                <h3 className="ui-text-xs font-mono uppercase tracking-wider text-ink-secondary">
                  {lang === 'vi' ? 'Mảnh Đồ' : 'Components'}
                </h3>
                <span className="ui-text-xs font-mono tabular-nums text-ink-muted">
                  {state.heldComponents.length}/8
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1">
                {Array.from({ length: 8 }).map((_, idx) => {
                  const cid = state.heldComponents[idx];
                  const comp = cid ? index.itemsById.get(cid) : null;
                  const isArmed = armedShelfComp?.shelfIdx === idx;
                  return comp ? (
                    <button
                      key={`${cid}-${idx}`}
                      type="button"
                      draggable
                      data-shelf-comp={cid}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/x-tft-shelf-component', JSON.stringify({ compId: cid, shelfIdx: idx }));
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onClick={() => {
                        setArmedConsumable(null);
                        setArmedItemId(cid);
                        setArmedShelfComp(isArmed ? null : { compId: cid, shelfIdx: idx });
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        commit((prev) => ({ ...prev, heldComponents: prev.heldComponents.filter((_, i) => i !== idx) }));
                      }}
                      title={lang === 'vi' ? `${comp.viName} (kéo vào tướng để ghép · chuột phải xóa)` : `${comp.name} (drag onto unit to combine · right-click remove)`}
                      className={`h-9 rounded border bg-canvas flex items-center justify-center cursor-grab active:cursor-grabbing ${
                        isArmed ? 'border-amber-accent bg-amber-soft' : 'border-amber-border/70 hover:border-amber-accent'
                      }`}
                    >
                      <img src={comp.icon} alt={comp.name} decoding="async" className="w-7 h-7 rounded-sm object-cover pointer-events-none" />
                    </button>
                  ) : (
                    <div key={`ce-${idx}`} className="h-9 rounded border border-dashed border-border bg-canvas/40" />
                  );
                })}
              </div>

              {completedBag.length > 0 && (
                <div className="pt-1.5 border-t border-border/60 space-y-1">
                  <div className="ui-text-xs font-mono uppercase text-ink-muted">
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
                          title={lang === 'vi' ? it.viName : it.name}
                          className={`p-0.5 rounded border bg-canvas cursor-pointer ${
                            armedItemId === iid ? 'border-amber-accent bg-amber-soft' : 'border-border-strong hover:border-amber-border'
                          }`}
                        >
                          <img src={it.icon} alt={it.name} decoding="async" className="w-7 h-7 rounded-sm object-cover" />
                        </button>
                      ) : null;
                    })}
                  </div>
                </div>
              )}

              {/* 1-row 5 Consumables */}
              <div className="pt-1.5 border-t border-border/60 space-y-1">
                <div className="grid grid-cols-5 gap-1">
                  {CONSUMABLES_META.map((cm) => {
                    const Icon = CONSUMABLE_ICON[cm.id];
                    const active = cm.id === 'anvil' ? anvilOpen : armedConsumable === cm.id;
                    return (
                      <button
                        key={cm.id}
                        ref={cm.id === 'anvil' ? anvilBtnRef : undefined}
                        type="button"
                        draggable={cm.id !== 'anvil'}
                        onDragStart={cm.id !== 'anvil' ? (e) => e.dataTransfer.setData('application/x-tft-consumable', cm.id) : undefined}
                        onClick={() => {
                          if (cm.id === 'anvil') {
                            if (telemetry.encMeta.quickAnvilTier) setAnvilTier(telemetry.encMeta.quickAnvilTier);
                            setAnvilOpen((v) => !v);
                            setArmedConsumable(null);
                          } else {
                            setArmedItemId(null);
                            setArmedShelfComp(null);
                            setAnvilOpen(false);
                            setArmedConsumable(armedConsumable === cm.id ? null : cm.id);
                          }
                        }}
                        title={`${lang === 'vi' ? cm.nameVi : cm.nameEn}: ${lang === 'vi' ? cm.descVi : cm.descEn}`}
                        data-consumable={cm.id}
                        className={`min-h-[38px] p-1 rounded border flex flex-col items-center justify-center gap-0.5 font-mono text-[11px] cursor-pointer ${
                          active
                            ? 'border-amber-accent bg-amber-soft text-amber-accent'
                            : 'border-border bg-canvas text-ink-secondary hover:border-amber-border hover:text-ink'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span className="leading-none">{lang === 'vi' ? cm.shortVi : cm.shortEn}</span>
                      </button>
                    );
                  })}
                </div>

                <Popover
                  open={anvilOpen}
                  onClose={() => setAnvilOpen(false)}
                  triggerRef={anvilBtnRef}
                  width={290}
                  maxHeight={260}
                  align="left"
                  zIndex={85}
                  className="p-2 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <TabsList>
                      {(['component', 'combined', 'artifact'] as const).map((t) => (
                        <TabsTrigger key={t} active={anvilTier === t} onClick={() => setAnvilTier(t)} className="min-h-[24px] px-2 text-[11px]">
                          {t === 'component' ? (lang === 'vi' ? 'Mảnh' : 'Comp') : t === 'artifact' ? 'Ornn' : (lang === 'vi' ? 'Đồ' : 'Std')}
                        </TabsTrigger>
                      ))}
                    </TabsList>
                    <Button variant="ghost" size="xs" onClick={() => setAnvilOpen(false)} aria-label="Close anvil picker">
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-1 max-h-40 overflow-y-auto dark-scroll">
                    {getAnvilPool(anvilTier, index).map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        title={lang === 'vi' ? it.viName : it.name}
                        onClick={() => handlePickAnvilItem(it)}
                        className="p-0.5 rounded border border-border bg-surface hover:border-amber-accent cursor-pointer"
                      >
                        <img src={it.icon} alt={it.name} decoding="async" className="w-7 h-7 rounded-sm object-cover" />
                      </button>
                    ))}
                  </div>
                </Popover>
              </div>
            </section>

            {/* Traits & +1 Mốc fills remaining Left Rail height */}
            <section className="flex-1 min-h-0 rounded-lg border border-border bg-surface p-2 flex flex-col gap-1.5 overflow-hidden">
              <div className="shrink-0 flex items-center justify-between">
                <h3 className="ui-text-xs font-mono uppercase tracking-wider text-ink-secondary">
                  {lang === 'vi' ? 'Tộc / Hệ' : 'Traits'}
                </h3>
                <span className="ui-text-xs font-mono tabular-nums text-amber-accent">
                  {telemetry.activeTraits.filter((t) => t.active).length}
                </span>
              </div>

              {telemetry.encMeta.hasGolemEmblems && (
                <div className="shrink-0 rounded border border-amber-border/50 bg-canvas p-1.5 space-y-1" data-golem-strip="true">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10.5px] uppercase text-amber-accent font-semibold">
                      {lang === 'vi' ? `Golem Ấn (${telemetry.golemEmblems.length}/3)` : `Golem Emblems (${telemetry.golemEmblems.length}/3)`}
                    </span>
                    <Button
                      ref={golemBtnRef}
                      variant="primary"
                      size="xs"
                      data-btn-golem-picker="true"
                      onClick={() => setGolemPickerOpen((v) => !v)}
                    >
                      <Plus className="w-3 h-3" />
                      <span>{lang === 'vi' ? 'Ấn' : 'Add'}</span>
                    </Button>
                  </div>
                  {telemetry.golemEmblems.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {telemetry.golemEmblems.map((tid, gi) => {
                        const tr = index.traitsById.get(tid);
                        if (!tr) return null;
                        return (
                          <button
                            key={`${tid}-${gi}`}
                            type="button"
                            onClick={() =>
                              commit((prev) => ({
                                ...prev,
                                golemEmblems: (prev.golemEmblems ?? []).filter((_, i) => i !== gi),
                              }))
                            }
                            title={lang === 'vi' ? 'Bấm để gỡ ấn Golem' : 'Click to remove Golem emblem'}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-border bg-amber-soft/50 text-[11px] font-mono text-amber-accent cursor-pointer"
                          >
                            <span>{lang === 'vi' ? tr.viName : tr.name}</span>
                            <X className="w-2.5 h-2.5" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <Popover
                    open={golemPickerOpen}
                    onClose={() => setGolemPickerOpen(false)}
                    triggerRef={golemBtnRef}
                    width={300}
                    maxHeight={300}
                    align="left"
                    zIndex={85}
                    data-golem-picker="true"
                    className="p-2 space-y-1.5"
                  >
                    <div className="flex items-center justify-between font-mono text-[11px] text-amber-accent">
                      <span>{lang === 'vi' ? 'Chọn tối đa 3 Ấn Golem' : 'Pick up to 3 Golem Emblems'}</span>
                      <Button variant="ghost" size="xs" onClick={() => setGolemPickerOpen(false)}>
                        <X className="w-3 h-3" />
                      </Button>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {index.data.traits
                        .filter((t) => t.category !== 'solo_artist' && t.category !== 'system')
                        .map((tr) => {
                          const disabled = telemetry.golemEmblems.length >= 3;
                          return (
                            <button
                              key={tr.id}
                              type="button"
                              disabled={disabled}
                              data-golem-trait={tr.id}
                              onClick={() => {
                                commit((prev) => {
                                  const cur = prev.golemEmblems ?? [];
                                  if (cur.length >= 3) return prev;
                                  return { ...prev, golemEmblems: [...cur, tr.id] };
                                });
                              }}
                              className="inline-flex items-center gap-1 px-1.5 py-1 rounded border border-border bg-canvas text-[11px] text-ink hover:border-amber-accent disabled:opacity-40 cursor-pointer"
                            >
                              <GameIcon src={tr.icon} alt={tr.name} size="xs" tierRing="border-border" />
                              <span>{lang === 'vi' ? tr.viName : tr.name}</span>
                            </button>
                          );
                        })}
                    </div>
                  </Popover>
                </div>
              )}

              <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-1 dark-scroll">
                {telemetry.activeTraits.length === 0 ? (
                  <p className="ui-text-xs text-ink-muted leading-snug">
                    {lang === 'vi' ? 'Chọn tướng ở khay dưới để kích hoạt Tộc/Hệ.' : 'Add units below to compute traits.'}
                  </p>
                ) : (
                  telemetry.activeTraits.slice(0, 12).map((t) => {
                    const isFiltered = traitFilter === t.trait.id;
                    const excess = t.deadWeight ? t.count - t.reached : 0;
                    const ratio = t.nextMin ? `${t.count}/${t.nextMin}` : `${t.count}`;
                    const labelText = excess > 0 ? (lang === 'vi' ? `${ratio} · dư ${excess}` : `${ratio} · +${excess} extra`) : ratio;
                    return (
                      <button
                        key={t.trait.id}
                        type="button"
                        onClick={() => setTraitFilter(isFiltered ? null : t.trait.id)}
                        className={`w-full flex items-center justify-between gap-1 px-2 py-1 rounded border text-left ui-text-xs cursor-pointer ${
                          isFiltered
                            ? 'border-amber-accent bg-amber-soft/70'
                            : t.active
                              ? 'border-amber-border/55 bg-canvas'
                              : 'border-transparent bg-canvas/45 opacity-80'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <GameIcon src={t.trait.icon} alt={t.trait.name} size="xs" tierRing="border-border" />
                          <span className={`truncate ${t.active ? 'text-ink font-medium' : 'text-ink-secondary'}`}>
                            {lang === 'vi' ? t.trait.viName : t.trait.name}
                          </span>
                        </div>
                        <span className={`font-mono tabular-nums whitespace-nowrap ${t.active ? 'text-amber-accent font-semibold' : 'text-ink-muted'}`}>
                          {labelText}
                        </span>
                      </button>
                    );
                  })
                )}

                {telemetry.closers.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-border/60 space-y-1">
                    <div className="ui-text-xs font-mono uppercase tracking-wider text-amber-accent">
                      {lang === 'vi' ? '+1 Mốc' : '+1 Closer'}
                    </div>
                    {telemetry.closers.slice(0, 2).map((c) => (
                      <button
                        key={c.unit.id}
                        type="button"
                        onClick={() => handleQuickAddUnit(c.unit.id)}
                        className="w-full flex items-center justify-between gap-1.5 p-1 rounded border border-border bg-canvas hover:border-amber-border text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <GameIcon src={c.unit.icon} alt={c.unit.displayName} size="xs" tierRing="border-amber-border/60" />
                          <div className="min-w-0">
                            <div className="ui-text-xs font-medium text-ink truncate">
                              {lang === 'vi' ? c.unit.viName : c.unit.displayName}
                            </div>
                            <div className="text-[11px] text-ink-muted truncate">
                              +{(lang === 'vi' ? c.closesTraitsVi : c.closesTraits).join(', ')}
                            </div>
                          </div>
                        </div>
                        <Plus className="w-3.5 h-3.5 text-amber-accent shrink-0" strokeWidth={2} />
                      </button>
                    ))}
                  </div>
                )}

                {telemetry.flexPartners.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-border/60 space-y-1" data-challenger-flex="true">
                    <div className="ui-text-xs font-mono uppercase tracking-wider text-ok">
                      {lang === 'vi' ? 'Kẹp Thách Đấu' : 'Flex Partners'}
                    </div>
                    {telemetry.flexPartners.map((fp) => (
                      <button
                        key={fp.unit.id}
                        type="button"
                        onClick={() => handleQuickAddUnit(fp.unit.id)}
                        className="w-full flex items-center justify-between gap-1.5 p-1 rounded border border-ok/30 bg-canvas hover:border-ok text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <GameIcon src={fp.unit.icon} alt={fp.unit.displayName} size="xs" tierRing="border-ok/50" />
                          <div className="min-w-0">
                            <div className="ui-text-xs font-medium text-ink truncate">
                              {lang === 'vi' ? fp.unit.viName : fp.unit.displayName}
                            </div>
                            <div className="text-[10.5px] font-mono text-ok/90 truncate tabular-nums">
                              {Math.round(fp.partner.co_rate * 100)}% · #{fp.partner.avg_placement}
                            </div>
                          </div>
                        </div>
                        <Plus className="w-3.5 h-3.5 text-ok shrink-0" strokeWidth={2} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </aside>

          {/* CENTER ARENA: 5 Interest Pillars + Unclipped 4x7 Hex Grid + 9-Slot Bench */}
          <div className="builder-arena-center flex flex-col items-center justify-center gap-2 min-w-0 min-h-0">
            <div className="flex items-center gap-2 w-full justify-center flex-1 min-h-0">
              <div
                aria-label="Gold interest pillars"
                title={
                  telemetry.maxInterest === 0
                    ? (lang === 'vi' ? 'Không lợi tức' : 'No interest')
                    : (lang === 'vi' ? `Lợi tức +${telemetry.econ.interest}g / tối đa +${telemetry.maxInterest}g` : `Interest +${telemetry.econ.interest}g / max +${telemetry.maxInterest}g`)
                }
                className="hidden sm:flex flex-col-reverse items-center gap-1 shrink-0 py-1.5 px-1 rounded border border-border bg-surface/80"
              >
                {Array.from({ length: 5 }).map((_, i) => (
                  <span
                    key={i}
                    className={`w-3 h-6 rounded-[2px] border transition-colors duration-150 ${
                      telemetry.econ.interest >= i + 1 ? 'border-amber-accent bg-amber-accent/85' : 'border-border-strong bg-canvas'
                    }`}
                  />
                ))}
                <span className="font-mono text-[11px] tabular-nums text-amber-accent leading-none pt-0.5">
                  {maxPillars > 5 ? `C${maxPillars}` : '50g'}
                </span>
              </div>

              <HexBoard
                units={state.units}
                ghostSlots={ghostSlots}
                warnings={telemetry.warnings}
                augments={state.augments}
                augClassMap={augClassMap}
                vn2Snapshot={vn2Snapshot}
                unlockByUnitId={telemetry.unlockEval.byUnitId}
                catalystsByUnitId={telemetry.unlockEval.catalystsByUnitId}
                index={index}
                lang={lang}
                armedItemId={armedItemId}
                armedConsumable={armedConsumable}
                dismissEpoch={dismissEpoch}
                onCancelArm={() => { setArmedItemId(null); setArmedShelfComp(null); setArmedConsumable(null); }}
                onDropUnit={handleAddUnitAt}
                onQuickAddUnit={handleQuickAddUnit}
                onToggleUnlocked={handleToggleUnlocked}
                onHoverHex={handleHoverHex}
                onRightClickHex={handleMoveHexToBench}
                onEquipShelfComponent={handleEquipShelfComponent}
                onMoveHex={handleMoveHex}
                onMoveBenchToHex={handleMoveBenchToHex}
                onMoveEquippedItem={(payload, r, c) => handleMoveEquippedItem(payload, { kind: 'board', row: r, col: c })}
                onRemoveHex={handleRemoveHex}
                onSetStar={handleSetStar}
                onEquipItem={handleEquipItem}
                onUnequipItem={handleUnequipItem}
                onToggleRadiant={handleToggleRadiant}
                onReforgeUnitItem={handleReforgeUnitItem}
                onApplyConsumableToHex={handleApplyConsumableToHex}
                onTransferItems={handleTransferItems}
                onApplyPreset={(preset: PositioningPresetId) => {
                  commit((prev) => ({ ...prev, units: applyPositioningPreset(preset, prev.units, index) }));
                }}
                onInspectInCodex={onInspectInCodex}
                onApplyStage={ghostSlots.length > 0 ? handleApplyStage : undefined}
                stageNum={STAGE_LABELS[state.stage].num}
              />
            </div>

            <BenchBar
              bench={bench}
              index={index}
              lang={lang}
              copiesMap={telemetry.copiesMap}
              unlockByUnitId={telemetry.unlockEval.byUnitId}
              catalystsByUnitId={telemetry.unlockEval.catalystsByUnitId}
              mergeCandidates={telemetry.mergeCandidates}
              sellSuggestion={telemetry.sellSuggestion}
              topRollOdds={telemetry.topRollOdds}
              contestedMode={contestedMode}
              armedConsumable={armedConsumable}
              onToggleContested={() => setContestedMode((v) => !v)}
              onDropToBench={handleDropToBench}
              onSellDrop={handleSellDrop}
              onClickBenchSlot={handleClickBenchSlot}
              onRightClickBenchSlot={handleMoveBenchToBoard}
              onUnequipBenchItem={handleUnequipBenchItem}
              onHoverBenchSlot={handleHoverBench}
              onMerge={handleMerge}
              onApplySellSuggestion={handleApplySellSuggestion}
            />
          </div>

          {/* RIGHT RAIL: Hero HP/Verdict + Utility + Augments + 3-Tab [Ghép Đồ | Khắc Chế | Mở Khóa] */}
          <aside className="flex flex-col gap-2 min-w-0 min-h-0">
            <section
              data-hero-hp-card="true"
              data-hp-zone={hpZone}
              className={`shrink-0 rounded-lg border ${hpCardBorder} bg-surface p-2 space-y-1.5 transition-colors duration-150`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 font-mono ui-text-xs uppercase text-ink-secondary">
                  <Heart className={`w-3.5 h-3.5 ${hpTextCls}`} strokeWidth={2} />
                  <span>{lang === 'vi' ? 'Máu & Nhịp' : 'HP & Tempo'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono ui-text-xs text-ink-muted tabular-nums">
                    ~{telemetry.econ.livesLeft} {lang === 'vi' ? 'mạng' : 'lives'}
                  </span>
                  <span data-verdict={telemetry.econ.verdict} className={`px-2 py-0.5 text-[11px] font-mono font-semibold rounded border whitespace-nowrap ${verdictMeta.cls}`}>
                    {lang === 'vi' ? verdictMeta.vi : verdictMeta.en}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-1">
                  <input
                    type="number"
                    min={0}
                    max={150}
                    aria-label="HP"
                    data-hero-hp="true"
                    value={match.hp}
                    onChange={(e) => setMatch((m) => ({ ...m, hp: Math.max(0, Math.min(150, Number(e.target.value) || 0)) }))}
                    style={{ fontSize: 'clamp(24px, 1.8vw, 34px)', lineHeight: 1 }}
                    className={`w-[3.1ch] bg-transparent font-mono font-bold tabular-nums tracking-tight focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${hpTextCls}`}
                  />
                  <span className="font-mono ui-text-xs text-ink-muted font-semibold">HP</span>
                </div>
                <div className="inline-flex items-center rounded border border-border bg-canvas">
                  <button
                    type="button"
                    aria-label="HP minus 5"
                    onClick={() => setMatch((m) => ({ ...m, hp: Math.max(0, m.hp - 5) }))}
                    className="min-h-[28px] px-2.5 font-mono text-sm text-ink-muted hover:text-danger cursor-pointer"
                  >
                    -
                  </button>
                  <button
                    type="button"
                    aria-label="HP plus 5"
                    onClick={() => setMatch((m) => ({ ...m, hp: Math.min(150, m.hp + 5) }))}
                    className="min-h-[28px] px-2.5 font-mono text-sm text-ink-muted hover:text-ok border-l border-border cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="relative h-2 rounded-full bg-canvas overflow-visible border border-border/80">
                <div
                  data-hp-bar="true"
                  style={{ width: `${hpPct}%` }}
                  className={`h-full rounded-full transition-[width,background-color] duration-200 ${hpBarCls}`}
                />
                {hpMilestone && (
                  <span
                    data-hp-milestone={String(hpMilestone)}
                    title={lang === 'vi' ? `Phúc Lành Ánh Sáng kích hoạt ở ${hpMilestone} HP` : `Radiant Blessing cashout at ${hpMilestone} HP`}
                    style={{ left: `${hpMilestone}%` }}
                    className="absolute -top-0.5 -bottom-0.5 w-[2px] bg-amber-accent z-10 pointer-events-none"
                  />
                )}
              </div>
              {hpMilestone && (
                <Badge variant="gold" className="text-[10.5px]">
                  {match.hp <= hpMilestone
                    ? (lang === 'vi' ? 'Đã chạm 40 HP: nhận Phúc Lành!' : '40 HP reached: cashout!')
                    : (lang === 'vi' ? 'Mốc 40 HP nhận báu vật lớn' : '40 HP cashout milestone')}
                </Badge>
              )}

              <p className="ui-text-xs text-ink-secondary leading-snug line-clamp-2">
                {match.hp < 30
                  ? (lang === 'vi'
                      ? 'Quy tắc <30 HP: Ngừng ôm tiền, ghép sạch mảnh và ALL-IN giữ Top 4.'
                      : '<30 HP rule: Stop greeding interest, slam items, and ALL-IN for Top 4.')
                  : (lang === 'vi' ? telemetry.econ.reasonVi : telemetry.econ.reasonEn)}
              </p>
            </section>

            {/* 3 Functional Utility Lights */}
            <section className="shrink-0 rounded-lg border border-border bg-surface p-2 utility-grid-wrap">
              <div className="grid grid-cols-3 items-stretch gap-1">
                {utilBadges.map((u) => (
                  <button
                    key={u.key}
                    type="button"
                    onClick={() => { if (!u.data.active) setUtilityHighlightIds(u.data.fixItemIds); }}
                    title={u.data.active ? u.data.providers.join(', ') : u.full}
                    className={`ui-btn px-1.5 rounded border font-mono whitespace-nowrap cursor-pointer ${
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

            <AugmentInspectorPanel
              augments={state.augments}
              augClassMap={augClassMap}
              index={index}
              lang={lang}
              stage={match.stage}
              round={match.round}
              hp={match.hp}
              gold={match.gold}
              encounterId={telemetry.encounterId}
              golemEmblems={telemetry.golemEmblems}
              units={state.units}
              activeTraits={telemetry.activeTraits}
              dismissEpoch={dismissEpoch}
              onSetAugmentAt={handleSetAugmentAt}
              onRemoveAugmentAt={handleRemoveAugmentAt}
              onClaimGold={(g) => setMatch((m) => ({ ...m, gold: Math.min(200, m.gold + g) }))}
              onClaimHp={(hp) => setMatch((m) => ({ ...m, hp: Math.min(150, m.hp + hp) }))}
              onClaimXp={handleClaimXp}
            />

            {(telemetry.augmentBalance.warningVi || telemetry.augmentBalance.warningEn) && (
              <div className="shrink-0 rounded border border-warn/40 bg-warn-soft/55 px-2 py-1 ui-text-xs text-warn leading-snug">
                {lang === 'vi' ? telemetry.augmentBalance.warningVi : telemetry.augmentBalance.warningEn}
              </div>
            )}

            {/* 3-Tab Panel filling remaining Right Rail height */}
            <section className="flex-1 min-h-0 rounded-lg border border-border bg-surface p-2 flex flex-col gap-1.5 overflow-hidden">
              <TabsList className="shrink-0 grid grid-cols-3 w-full">
                <TabsTrigger active={rightTab === 'slam'} onClick={() => setRightTab('slam')}>
                  {lang === 'vi' ? 'Ghép Đồ' : 'Slam'}
                </TabsTrigger>
                <TabsTrigger active={rightTab === 'scout'} onClick={() => setRightTab('scout')}>
                  {lang === 'vi' ? 'Khắc Chế' : 'Scout'}
                </TabsTrigger>
                <TabsTrigger
                  data-tab-unlock="true"
                  active={rightTab === 'unlock'}
                  onClick={() => setRightTab('unlock')}
                >
                  <span>{lang === 'vi' ? 'Mở Khóa' : 'Unlock'}</span>
                  {telemetry.unlockEval.badgeCount > 0 && (
                    <span className="px-1 py-0 text-[10px] leading-tight rounded bg-amber-accent text-canvas font-bold tabular-nums">
                      {telemetry.unlockEval.badgeCount}
                    </span>
                  )}
                </TabsTrigger>
              </TabsList>

              <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-1.5 dark-scroll">
                {rightTab === 'slam' ? (
                  <>
                    <div className={`rounded border px-2 py-1 ui-text-xs font-mono ${
                      telemetry.spatulaVerdict.action === 'TAKE'
                        ? 'border-amber-border bg-amber-soft/50 text-amber-accent'
                        : 'border-border bg-canvas text-ink-muted'
                    }`}>
                      <span className="font-bold mr-1">
                        {lang === 'vi'
                          ? `Xẻng/Chảo: ${telemetry.spatulaVerdict.action === 'TAKE' ? 'LẤY' : 'BỎ QUA'}`
                          : `Spat/Pan: ${telemetry.spatulaVerdict.action}`}
                      </span>
                      <span className="font-sans text-[11px] text-ink-secondary">
                        {lang === 'vi' ? telemetry.spatulaVerdict.reasonVi : telemetry.spatulaVerdict.reasonEn}
                      </span>
                    </div>
                    {telemetry.slamReport.slams.length === 0 ? (
                      <p className="ui-text-xs text-ink-muted leading-snug">
                        {lang === 'vi' ? telemetry.slamReport.holdAdviceVi : telemetry.slamReport.holdAdviceEn}
                      </p>
                    ) : (
                      telemetry.slamReport.slams.slice(0, 3).map((s) => (
                        <div key={`${s.item.id}-${s.recipeIds.join('-')}`} className="rounded border border-border bg-canvas p-2 ui-text-xs space-y-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <img src={s.item.icon} alt={s.item.name} decoding="async" className="w-6 h-6 rounded-sm object-cover shrink-0" />
                              <span className="font-semibold text-ink truncate">{lang === 'vi' ? s.item.viName : s.item.name}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleQuickEquipSlam(s.item.id, s.targetUnitId)}
                              className="ui-btn font-mono px-2 rounded border border-amber-border bg-amber-soft text-amber-accent cursor-pointer shrink-0"
                            >
                              {lang === 'vi' ? 'Gắn' : 'Equip'}
                            </button>
                          </div>
                          {s.carouselTarget && (
                            <div className="text-[11px] font-mono text-ink-muted truncate">
                              {lang === 'vi' ? 'Đi chợ:' : 'Car:'} {s.carouselTarget.componentName} -&gt; {lang === 'vi' ? s.carouselTarget.resultItem.viName : s.carouselTarget.resultItem.name}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </>
                ) : rightTab === 'scout' ? (
                  <div className="flex flex-wrap gap-1.5">
                    {ENEMY_THREAT_CHIPS.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        disabled={state.units.length === 0}
                        onClick={() => {
                          const plan = planCounterPositioning(ch.id, state.units, index, lang);
                          commit((prev) => ({ ...prev, units: plan.nextUnits }));
                        }}
                        className="ui-btn font-mono px-2.5 rounded border border-border bg-canvas text-ink-secondary hover:border-amber-border hover:text-amber-accent disabled:opacity-40 cursor-pointer"
                      >
                        {lang === 'vi' ? ch.vi : ch.en}
                      </button>
                    ))}
                  </div>
                ) : telemetry.unlockEval.activeList.length === 0 ? (
                  <p className="ui-text-xs text-ink-muted leading-snug">
                    {lang === 'vi'
                      ? 'Chưa có tướng Mở Khóa hoặc tướng mồi trên bàn. Bấm nút Khóa ở khay dưới để lọc 32 tướng.'
                      : 'No unlockable or catalyst units active. Click Lock in the tray below to browse all 32.'}
                  </p>
                ) : (
                  telemetry.unlockEval.activeList.map((u) => {
                    const isOpen = u.status === 'ready' || u.status === 'unlocked';
                    return (
                      <div key={u.unit.id} className="rounded border border-border bg-canvas p-2 ui-text-xs space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <GameIcon src={u.unit.icon} alt={u.unit.displayName} size="xs" tierRing={isOpen ? 'border-ok' : 'border-amber-border'} />
                            <span className="font-semibold text-ink truncate">
                              {lang === 'vi' ? u.unit.viName : u.unit.displayName}
                            </span>
                            <span className={`font-mono text-[10.5px] shrink-0 ${isOpen ? 'text-ok' : 'text-amber-accent'}`}>
                              {u.progressLabel ?? (isOpen ? '✓' : 'locked')}
                            </span>
                          </div>
                          <button
                            type="button"
                            data-tab-toggle-unlock={u.unit.id}
                            onClick={() => handleToggleUnlocked(u.unit.id)}
                            title={lang === 'vi' ? 'Đánh dấu đã mở khóa' : 'Mark unlocked'}
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border font-mono text-[10.5px] shrink-0 cursor-pointer ${
                              u.isManual
                                ? 'border-ok/50 bg-ok-soft text-ok'
                                : 'border-border bg-surface text-ink-muted hover:text-ok'
                            }`}
                          >
                            {isOpen ? <LockOpen className="w-3 h-3" strokeWidth={2} /> : <CheckCircle2 className="w-3 h-3" strokeWidth={2} />}
                          </button>
                        </div>
                        <p className="text-[11px] text-ink-secondary leading-snug">
                          {u.reqLevel ? `[${lang === 'vi' ? 'Cấp' : 'Lvl'} ${u.reqLevel}+] ` : ''}
                          {lang === 'vi' ? u.questVi : u.questText}
                        </p>
                        {u.missingCatalystIds.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {u.missingCatalystIds.map((cid) => {
                              const cat = index.unitsById.get(cid);
                              return cat ? (
                                <button
                                  key={cid}
                                  type="button"
                                  onClick={() => handleQuickAddUnit(cid)}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#38bdf8]/45 bg-[#38bdf8]/10 text-[#7dd3fc] font-mono text-[10.5px] cursor-pointer"
                                >
                                  <Plus className="w-2.5 h-2.5" strokeWidth={2} />
                                  <span>{lang === 'vi' ? cat.viName : cat.displayName}</span>
                                </button>
                              ) : null;
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </aside>
        </div>

        {/* Pinned Fluid Bottom Shop/Econ Dock */}
        <ShopEconDock
          index={index}
          lang={lang}
          density={density}
          level={state.level}
          teamCap={telemetry.effectiveTeamCap}
          boardCount={state.units.length}
          extraSlots={telemetry.autoExtraSlots + (state.manualExtraSlots ?? 0)}
          onCycleExtraSlots={() => {
            commit((prev) => {
              const cur = prev.manualExtraSlots ?? 0;
              return { ...prev, manualExtraSlots: cur >= 2 ? 0 : cur + 1 };
            });
          }}
          match={match}
          econ={telemetry.econ}
          vn2Snapshot={vn2Snapshot}
          unlockByUnitId={telemetry.unlockEval.byUnitId}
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
          onQuickAddToBench={handleQuickAddToBench}
          onClickItem={(item) => {
            if (item.tier === 'component') handleAddComponent(item.id);
            else { setArmedConsumable(null); setArmedItemId((prev) => (prev === item.id ? null : item.id)); }
          }}
          onClickAugment={(aid) => {
            const emptyIdx = [0, 1, 2].find((i) => !state.augments[i]);
            if (emptyIdx === undefined) return;
            handleSetAugmentAt(emptyIdx, aid);
          }}
        />
      </div>

      {/* Controlled Lazy Coach Drawer anchored cleanly ABOVE ShopEconDock */}
      {coachOpen && (
        <Suspense fallback={null}>
          <BuilderCoachBubble
            context={coachCtx}
            unlockEval={telemetry.unlockEval}
            vn2Snapshot={vn2Snapshot}
            lang={lang}
            isDemoMode={isDemoMode}
            open={coachOpen}
            onClose={() => setCoachOpen(false)}
            onDirtyChange={setCoachDirty}
            boardFingerprint={`${state.stage}-${state.level}-${match.hp}-${match.gold}-${state.units.map((u) => `${u.unitId}:${u.star}:${u.itemIds.join(',')}`).join('|')}`}
            onApplyLayout={(nextUnits) => {
              commit((prev) => ({ ...prev, units: nextUnits }));
              toast.success(lang === 'vi' ? 'Đã áp dụng xếp bài khắc chế' : 'Applied counter positioning');
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
