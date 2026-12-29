import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Scale, Search, Trash2, X } from 'lucide-react';
import type { ActiveTraitStatus, BuilderIndex, HexUnit } from '../../../domain/entities/builder';
import type { AugmentTierFilter, EncounterId } from '../../../domain/entities/encounter';
import type { UiLang } from '../../../domain/entities/tft';
import {
  getTopAugmentRecommendations,
  rankThreeAugmentChoices,
  type AugmentSpotContext,
} from '../../../domain/rules/augmentAdvisor';
import type { ClassifiedAugment } from '../../../domain/rules/augmentClassifier';
import { getAutoAugmentTier } from '../../../domain/rules/encounterEngine';
import { createSearchIndex, searchIndexed } from '../../../domain/rules/smartSearch';
import { GameIcon } from '../../shared/GameIcon';
import { Badge } from '../../shared/ui/badge';
import { Button } from '../../shared/ui/button';
import { Input } from '../../shared/ui/input';
import { Popover } from '../../shared/ui/popover';

interface AugmentInspectorPanelProps {
  augments: string[];
  augClassMap: Map<string, ClassifiedAugment>;
  index: BuilderIndex;
  lang: UiLang;
  stage: number;
  round: number;
  hp: number;
  gold: number;
  encounterId: EncounterId;
  golemEmblems?: string[];
  units: HexUnit[];
  activeTraits: ActiveTraitStatus[];
  dismissEpoch?: number;
  onSetAugmentAt: (slotIdx: number, augId: string) => void;
  onRemoveAugmentAt: (slotIdx: number) => void;
  onClaimGold: (amount: number) => void;
  onClaimHp: (amount: number) => void;
  onClaimXp: (amount: number) => void;
}

const SLOT_ROUNDS: Array<{ stage: number; round: number; label: string }> = [
  { stage: 2, round: 1, label: '2-1' },
  { stage: 3, round: 2, label: '3-2' },
  { stage: 4, round: 2, label: '4-2' },
];

const TIER_CHIPS: Array<{ id: AugmentTierFilter; vi: string; en: string }> = [
  { id: 'all', vi: 'Tất cả', en: 'All' },
  { id: 'Silver', vi: 'Bạc', en: 'Silver' },
  { id: 'Gold', vi: 'Vàng', en: 'Gold' },
  { id: 'Prismatic', vi: 'Kim Cương', en: 'Prismatic' },
];

const GRADE_CLS: Record<string, 'gold' | 'emerald' | 'neutral'> = {
  S: 'gold',
  A: 'emerald',
  B: 'neutral',
  C: 'neutral',
};

export function AugmentInspectorPanel({
  augments,
  augClassMap,
  index,
  lang,
  stage,
  round,
  hp,
  gold,
  encounterId,
  golemEmblems = [],
  units,
  activeTraits,
  dismissEpoch = 0,
  onSetAugmentAt,
  onRemoveAugmentAt,
  onClaimGold,
  onClaimHp,
  onClaimXp,
}: AugmentInspectorPanelProps) {
  const [activeSlot, setActiveSlot] = useState<number | null>(null);
  const [mode, setMode] = useState<'inspect' | 'pick'>('inspect');
  const [query, setQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<AugmentTierFilter>('all');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const slotRefs = useRef<Array<HTMLButtonElement | null>>([null, null, null]);
  const activeTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setActiveSlot(null);
    setCompareIds([]);
    setQuery('');
  }, [dismissEpoch]);

  // Pre-normalized augment search index built ONCE per dataset load (< 1ms per keystroke)
  const augSearchIndex = useMemo(
    () =>
      createSearchIndex(index.data.augments, (a) => ({
        id: a.id,
        names: [a.name, a.viName],
        keywords: [a.tier, a.isPrismaticTour ? 'prismatic tour' : '', a.isHero ? 'hero' : ''],
      })),
    [index.data.augments],
  );

  const spotCtx: AugmentSpotContext = useMemo(
    () => ({
      stage,
      hp,
      gold,
      encounterId,
      golemEmblems,
      units,
      activeTraits,
      pickedAugmentIds: augments,
      augClassMap,
      index,
    }),
    [stage, hp, gold, encounterId, golemEmblems, units, activeTraits, augments, augClassMap, index],
  );

  const filteredPool = useMemo(() => {
    if (tierFilter === 'all') return index.data.augments;
    return index.data.augments.filter((a) => a.tier === tierFilter);
  }, [index.data.augments, tierFilter]);

  const topRecommended = useMemo(() => {
    if (activeSlot === null || mode !== 'pick' || query.trim() !== '') return [];
    return getTopAugmentRecommendations(filteredPool, augments, spotCtx, 6);
  }, [activeSlot, mode, query, filteredPool, augments, spotCtx]);

  const searchResults = useMemo(() => {
    if (activeSlot === null || mode !== 'pick' || query.trim() === '') return [];
    const pool =
      tierFilter === 'all'
        ? augSearchIndex
        : augSearchIndex.filter((entry) => entry.item.tier === tierFilter);
    return searchIndexed(query, pool, 12);
  }, [activeSlot, mode, query, tierFilter, augSearchIndex]);

  const rankedCompare = useMemo(
    () => (compareIds.length > 0 ? rankThreeAugmentChoices(compareIds, spotCtx) : []),
    [compareIds, spotCtx],
  );

  const activeAugId = activeSlot !== null ? augments[activeSlot] : undefined;
  const activeAug = activeAugId ? index.data.augments.find((a) => a.id === activeAugId) : null;
  const activeCls = activeAugId ? augClassMap.get(activeAugId) : null;

  const openSlot = (slotIdx: number) => {
    if (activeSlot === slotIdx) {
      setActiveSlot(null);
      return;
    }
    activeTriggerRef.current = slotRefs.current[slotIdx];
    const slotStage = SLOT_ROUNDS[slotIdx]?.stage ?? stage;
    const autoTier = getAutoAugmentTier(encounterId, slotStage);
    setTierFilter(autoTier ?? 'all');
    setActiveSlot(slotIdx);
    setQuery('');
    setMode(augments[slotIdx] ? 'inspect' : 'pick');
  };

  const toggleCompare = (aid: string) => {
    setCompareIds((prev) => {
      if (prev.includes(aid)) return prev.filter((x) => x !== aid);
      if (prev.length >= 3) return [...prev.slice(1), aid];
      return [...prev, aid];
    });
  };

  return (
    <section className="rounded-lg border border-border bg-surface p-2 space-y-1.5 shrink-0">
      <div className="flex items-center justify-between">
        <span className="ui-text-xs font-mono uppercase tracking-wider text-ink-secondary">
          {lang === 'vi' ? 'Lõi Công Nghệ' : 'Augments'}
        </span>
        <span className="ui-text-xs font-mono text-ink-muted tabular-nums">
          {augments.filter(Boolean).length}/3
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {SLOT_ROUNDS.map((sr, idx) => {
          const aid = augments[idx];
          const aug = aid ? index.data.augments.find((a) => a.id === aid) : null;
          const isCueRound = !aug && stage === sr.stage && round === sr.round;
          const isSelected = activeSlot === idx;
          return aug ? (
            <button
              key={sr.label}
              ref={(el) => { slotRefs.current[idx] = el; }}
              type="button"
              onClick={() => openSlot(idx)}
              data-aug-slot={idx}
              title={lang === 'vi' ? aug.viName : aug.name}
              className={`p-1 rounded border flex flex-col items-center gap-0.5 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400/70 ${
                isSelected
                  ? 'border-amber-accent bg-amber-soft/60'
                  : 'border-border-strong bg-canvas hover:border-amber-border'
              }`}
            >
              <GameIcon src={aug.icon} alt={aug.name} size="sm" tierRing="border-border" />
              <span className="ui-text-xs text-ink truncate w-full text-center leading-tight">
                {lang === 'vi' ? aug.viName : aug.name}
              </span>
            </button>
          ) : (
            <button
              key={sr.label}
              ref={(el) => { slotRefs.current[idx] = el; }}
              type="button"
              onClick={() => openSlot(idx)}
              data-aug-slot={idx}
              data-aug-cue={isCueRound ? 'true' : 'false'}
              className={`relative min-h-[50px] rounded border flex flex-col items-center justify-center gap-0.5 font-mono ui-text-xs cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400/70 ${
                isCueRound
                  ? 'border-amber-accent bg-amber-soft/45 text-amber-accent'
                  : isSelected
                    ? 'border-amber-border bg-elevated text-ink'
                    : 'border-dashed border-border bg-canvas/40 text-ink-muted hover:border-amber-border hover:text-ink'
              }`}
            >
              {isCueRound && (
                <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-accent" />
              )}
              <span>+</span>
              <span className="text-[11px]">{sr.label}</span>
            </button>
          );
        })}
      </div>

      {/* Portal-Safe Augment Inspector / Advisor + 3-Choice Compare (click-outside + Esc) */}
      <Popover
        open={activeSlot !== null}
        onClose={() => setActiveSlot(null)}
        triggerRef={activeTriggerRef}
        width={mode === 'pick' ? 400 : 320}
        maxHeight={460}
        align="right"
        zIndex={85}
        data-augment-dialog="true"
        className="p-2.5 space-y-2 ui-text-xs"
      >
        {activeSlot !== null && mode === 'inspect' && activeAug && activeCls ? (
          <>
            <div className="flex items-start justify-between gap-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <GameIcon src={activeAug.icon} alt={activeAug.name} size="sm" tierRing="border-amber-border/60" />
                <div className="min-w-0">
                  <div className="font-semibold text-ink truncate leading-tight">
                    {lang === 'vi' ? activeAug.viName : activeAug.name}
                  </div>
                  <div className="font-mono text-[11px] text-ink-muted">
                    {activeAug.tier} · {activeCls.tags.join(', ')}
                  </div>
                </div>
              </div>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setActiveSlot(null)}
                aria-label="Close augment inspector"
                title={lang === 'vi' ? 'Đóng' : 'Close'}
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.75} />
              </Button>
            </div>

            <p className="text-ink-secondary leading-snug max-h-24 overflow-y-auto dark-scroll">
              {lang === 'vi' ? (activeAug.viDesc || activeAug.desc) : activeAug.desc}
            </p>

            <div className="flex flex-wrap gap-1">
              {activeCls.interestCapOverride && (
                <Badge variant="gold">
                  Cap: {activeCls.interestCapOverride * 10}g ({activeCls.interestCapOverride}g/v)
                </Badge>
              )}
              {activeCls.noInterest && (
                <Badge variant="crimson">
                  {lang === 'vi' ? 'Không lợi tức' : 'No interest'}
                </Badge>
              )}
              {activeCls.grantsTraitId && (
                <Badge variant="emerald">
                  +1 {index.traitsById.get(activeCls.grantsTraitId)?.viName ?? activeCls.grantsTraitId}
                </Badge>
              )}
            </div>

            {(activeCls.bonusGoldHint || activeCls.bonusHpHint || activeCls.bonusXpHint) && (
              <div className="flex flex-wrap gap-1">
                {activeCls.bonusGoldHint && (
                  <Button variant="primary" size="xs" onClick={() => onClaimGold(activeCls.bonusGoldHint!)} className="font-mono">
                    +{activeCls.bonusGoldHint}g
                  </Button>
                )}
                {activeCls.bonusHpHint && (
                  <Button variant="emerald" size="xs" onClick={() => onClaimHp(activeCls.bonusHpHint!)} className="font-mono">
                    +{activeCls.bonusHpHint} HP
                  </Button>
                )}
                {activeCls.bonusXpHint && (
                  <Button variant="outline" size="xs" onClick={() => onClaimXp(activeCls.bonusXpHint!)} className="font-mono">
                    +{activeCls.bonusXpHint} XP
                  </Button>
                )}
              </div>
            )}

            <div className="flex items-center gap-1.5 pt-1.5 border-t border-border/60">
              <Button variant="outline" size="sm" onClick={() => { setMode('pick'); setQuery(''); }} className="font-mono">
                <RefreshCw className="w-3 h-3" strokeWidth={1.75} />
                <span>{lang === 'vi' ? 'Đổi lõi' : 'Change'}</span>
              </Button>
              <Button variant="destructive" size="sm" onClick={() => { onRemoveAugmentAt(activeSlot); setActiveSlot(null); }} className="font-mono">
                <Trash2 className="w-3 h-3" strokeWidth={1.75} />
                <span>{lang === 'vi' ? 'Xóa' : 'Remove'}</span>
              </Button>
            </div>
          </>
        ) : activeSlot !== null ? (
          <>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
                <Input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Search augments"
                  placeholder={lang === 'vi' ? 'Tìm lõi...' : 'Search augments...'}
                  className="h-8 pl-7"
                />
              </div>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setActiveSlot(null)}
                aria-label="Close augment picker"
                title={lang === 'vi' ? 'Đóng' : 'Close'}
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.75} />
              </Button>
            </div>

            {/* Tier filter chips (auto-selected by Encounter on 2-1/3-2/4-2) */}
            <div className="flex flex-wrap items-center gap-1">
              {TIER_CHIPS.map((tc) => (
                <button
                  key={tc.id}
                  type="button"
                  data-aug-tier-filter={tc.id}
                  aria-pressed={tierFilter === tc.id}
                  onClick={() => setTierFilter(tc.id)}
                  className={`px-2 py-0.5 rounded border font-mono text-[11px] cursor-pointer transition-colors duration-100 ${
                    tierFilter === tc.id
                      ? tc.id === 'Prismatic'
                        ? 'border-[oklch(0.72_0.10_310/0.6)] bg-[oklch(0.72_0.10_310/0.16)] text-[oklch(0.88_0.08_310)] font-semibold'
                        : 'border-amber-accent bg-amber-soft text-amber-accent font-semibold'
                      : 'border-border bg-canvas text-ink-muted hover:text-ink'
                  }`}
                >
                  {lang === 'vi' ? tc.vi : tc.en}
                </button>
              ))}
            </div>

            {/* 3-Choice Compare Strip */}
            {rankedCompare.length > 0 && (
              <div data-aug-compare-strip="true" className="rounded border border-amber-border/55 bg-canvas p-2 space-y-1.5">
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="inline-flex items-center gap-1 text-amber-accent font-semibold">
                    <Scale className="w-3 h-3" strokeWidth={2} />
                    {lang === 'vi' ? `So sánh ${rankedCompare.length}/3 lõi` : `Compare ${rankedCompare.length}/3`}
                  </span>
                  <button type="button" onClick={() => setCompareIds([])} className="text-ink-muted hover:text-danger cursor-pointer">
                    {lang === 'vi' ? 'Xóa' : 'Clear'}
                  </button>
                </div>
                {rankedCompare.map((item) => (
                  <div
                    key={item.augment.id}
                    data-compare-rank={item.rank}
                    className={`flex items-center justify-between gap-1.5 p-1.5 rounded border ${
                      item.rank === 1 ? 'border-amber-accent bg-amber-soft/45' : 'border-border bg-surface'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`font-mono text-[10.5px] font-bold px-1 rounded shrink-0 ${item.rank === 1 ? 'bg-amber-accent text-canvas' : 'bg-canvas text-ink-muted'}`}>
                        {item.rank === 1 ? (lang === 'vi' ? '#1 TỐT NHẤT' : '#1 BEST') : `#${item.rank}`}
                      </span>
                      <GameIcon src={item.augment.icon} alt={item.augment.name} size="xs" tierRing="border-border" />
                      <div className="min-w-0">
                        <div className="font-semibold text-ink truncate">
                          {lang === 'vi' ? item.augment.viName : item.augment.name}
                        </div>
                        <div className="text-[10.5px] text-ink-secondary truncate">
                          {item.advice.score}đ · {lang === 'vi' ? item.advice.reasonVi : item.advice.reasonEn}
                        </div>
                      </div>
                    </div>
                    <Button
                      variant="primary"
                      size="xs"
                      onClick={() => {
                        onSetAugmentAt(activeSlot, item.augment.id);
                        setCompareIds([]);
                        setActiveSlot(null);
                      }}
                      className="font-mono shrink-0"
                    >
                      {lang === 'vi' ? 'Chọn lõi này' : 'Pick'}
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {query.trim() === '' ? (
              <div className="space-y-1">
                <div className="font-mono text-[10.5px] uppercase text-ink-muted">
                  {lang === 'vi' ? 'Top 6 gợi ý theo tình thế' : 'Top 6 recommended for spot'}
                </div>
                {topRecommended.map(({ augment: a, advice }) => {
                  const inCmp = compareIds.includes(a.id);
                  return (
                    <div key={a.id} data-aug-rec="true" className="flex items-center gap-1.5 px-1.5 py-1 rounded border border-border bg-canvas hover:border-amber-border">
                      <button
                        type="button"
                        onClick={() => {
                          onSetAugmentAt(activeSlot, a.id);
                          setActiveSlot(null);
                          setQuery('');
                        }}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <GameIcon src={a.icon} alt={a.name} size="sm" tierRing="border-border" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <Badge variant={GRADE_CLS[advice.grade]} className="px-1 py-0 text-[10px] shrink-0">
                              {advice.score}
                            </Badge>
                            <span className="font-medium text-ink truncate">
                              {lang === 'vi' ? a.viName : a.name}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-ink-secondary truncate">
                            {lang === 'vi' ? advice.reasonVi : advice.reasonEn}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        data-aug-add-compare={a.id}
                        onClick={() => toggleCompare(a.id)}
                        className={`px-1.5 py-1 rounded border font-mono text-[10.5px] shrink-0 cursor-pointer ${
                          inCmp ? 'border-amber-accent bg-amber-soft text-amber-accent font-semibold' : 'border-border text-ink-muted hover:text-ink'
                        }`}
                      >
                        {inCmp ? '✓' : (lang === 'vi' ? '+ SS' : '+ Cmp')}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-1 max-h-56 overflow-y-auto pr-0.5 dark-scroll">
                {searchResults.length === 0 ? (
                  <div className="text-ink-muted py-3 text-center">
                    {lang === 'vi' ? 'Không thấy lõi phù hợp.' : 'No matching augments.'}
                  </div>
                ) : (
                  searchResults.map((a) => {
                    const inCmp = compareIds.includes(a.id);
                    return (
                      <div key={a.id} className="flex items-center gap-1.5 px-1.5 py-1 rounded border border-transparent hover:border-amber-border hover:bg-canvas">
                        <button
                          type="button"
                          onClick={() => {
                            onSetAugmentAt(activeSlot, a.id);
                            setActiveSlot(null);
                            setQuery('');
                          }}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <GameIcon src={a.icon} alt={a.name} size="sm" tierRing="border-border" />
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-ink truncate">
                              {lang === 'vi' ? a.viName : a.name}
                            </div>
                            <div className="text-[11px] font-mono text-ink-muted truncate">{a.tier}</div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleCompare(a.id)}
                          className={`px-1.5 py-1 rounded border font-mono text-[10.5px] shrink-0 cursor-pointer ${
                            inCmp ? 'border-amber-accent bg-amber-soft text-amber-accent font-semibold' : 'border-border text-ink-muted hover:text-ink'
                          }`}
                        >
                          {inCmp ? '✓' : (lang === 'vi' ? '+ SS' : '+ Cmp')}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </>
        ) : null}
      </Popover>
    </section>
  );
}
