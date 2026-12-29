import { useMemo, useState } from 'react';
import { RefreshCw, Search, Trash2, X } from 'lucide-react';
import type { UiLang } from '../api/types';
import type { ClassifiedAugment } from '../builder/augmentClassifier';
import type { BuilderIndex } from '../builder/boardRules';
import { smartSearch } from '../builder/smartSearch';
import { GameIcon } from './GameIcon';

interface AugmentInspectorPanelProps {
  augments: string[];
  augClassMap: Map<string, ClassifiedAugment>;
  index: BuilderIndex;
  lang: UiLang;
  stage: number;
  round: number;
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

export function AugmentInspectorPanel({
  augments,
  augClassMap,
  index,
  lang,
  stage,
  round,
  onSetAugmentAt,
  onRemoveAugmentAt,
  onClaimGold,
  onClaimHp,
  onClaimXp,
}: AugmentInspectorPanelProps) {
  const [activeSlot, setActiveSlot] = useState<number | null>(null);
  const [mode, setMode] = useState<'inspect' | 'pick'>('inspect');
  const [query, setQuery] = useState('');

  const pickResults = useMemo(() => {
    if (activeSlot === null || mode !== 'pick') return [];
    return smartSearch(
      query,
      index.data.augments,
      (a) => ({
        id: a.id,
        names: [a.name, a.viName],
        keywords: [a.tier, a.isPrismaticTour ? 'prismatic tour' : '', a.isHero ? 'hero' : ''],
      }),
      12,
    );
  }, [activeSlot, mode, query, index.data.augments]);

  const activeAugId = activeSlot !== null ? augments[activeSlot] : undefined;
  const activeAug = activeAugId ? index.data.augments.find((a) => a.id === activeAugId) : null;
  const activeCls = activeAugId ? augClassMap.get(activeAugId) : null;

  const openSlot = (slotIdx: number) => {
    if (activeSlot === slotIdx && mode === (augments[slotIdx] ? 'inspect' : 'pick')) {
      setActiveSlot(null);
      return;
    }
    setActiveSlot(slotIdx);
    setQuery('');
    setMode(augments[slotIdx] ? 'inspect' : 'pick');
  };

  return (
    <section className="rounded-lg border border-border bg-surface p-2 space-y-1.5 relative">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-mono uppercase tracking-wider text-ink-secondary">
          {lang === 'vi' ? 'Lõi Công Nghệ' : 'Augments'}
        </span>
        <span className="font-mono text-[9.5px] text-ink-muted tabular-nums">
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
              type="button"
              onClick={() => openSlot(idx)}
              data-aug-slot={idx}
              title={lang === 'vi' ? aug.viName : aug.name}
              className={`p-1 rounded border flex flex-col items-center gap-0.5 cursor-pointer transition-colors duration-150 ${
                isSelected
                  ? 'border-amber-accent bg-amber-soft/60'
                  : 'border-border-strong bg-canvas hover:border-amber-border'
              }`}
            >
              <GameIcon src={aug.icon} alt={aug.name} size="xs" tierRing="border-border" />
              <span className="text-[9px] text-ink truncate w-full text-center leading-tight">
                {lang === 'vi' ? aug.viName : aug.name}
              </span>
            </button>
          ) : (
            <button
              key={sr.label}
              type="button"
              onClick={() => openSlot(idx)}
              data-aug-slot={idx}
              data-aug-cue={isCueRound ? 'true' : 'false'}
              className={`relative h-[46px] rounded border flex flex-col items-center justify-center gap-0.5 font-mono text-[9.5px] cursor-pointer transition-colors duration-150 ${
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
              <span className="text-[8.5px]">{sr.label}</span>
            </button>
          );
        })}
      </div>

      {/* Inline Augment Inspector */}
      {activeSlot !== null && mode === 'inspect' && activeAug && activeCls && (
        <div className="rounded-md border border-border-strong bg-elevated p-2 space-y-1.5 text-[11px]">
          <div className="flex items-start justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <GameIcon src={activeAug.icon} alt={activeAug.name} size="sm" tierRing="border-amber-border/60" />
              <div className="min-w-0">
                <div className="font-semibold text-ink truncate leading-tight">
                  {lang === 'vi' ? activeAug.viName : activeAug.name}
                </div>
                <div className="font-mono text-[9.5px] text-ink-muted">
                  {activeAug.tier} · {activeCls.tags.join(', ')}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveSlot(null)}
              aria-label="Close augment inspector"
              className="p-0.5 text-ink-muted hover:text-ink cursor-pointer"
            >
              <X className="w-3 h-3" strokeWidth={1.75} />
            </button>
          </div>

          <p className="text-[10.5px] text-ink-secondary leading-snug">
            {lang === 'vi' ? (activeAug.viDesc || activeAug.desc) : activeAug.desc}
          </p>

          {/* Deterministic effect summary or honest special mechanic label */}
          <div className="flex flex-wrap gap-1 pt-0.5">
            {activeCls.interestCapOverride && (
              <span className="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-amber-soft text-amber-accent border border-amber-border/60">
                Cap: {activeCls.interestCapOverride * 10}g ({activeCls.interestCapOverride}g/vòng)
              </span>
            )}
            {activeCls.noInterest && (
              <span className="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-warn-soft text-warn border border-warn/40">
                {lang === 'vi' ? 'Không lợi tức' : 'No interest'}
              </span>
            )}
            {activeCls.grantsTraitId && (
              <span className="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-ok-soft text-ok border border-ok/40">
                +1 {index.traitsById.get(activeCls.grantsTraitId)?.viName ?? activeCls.grantsTraitId}
              </span>
            )}
            {activeCls.isSpecialMechanic && (
              <span className="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-canvas text-ink-muted border border-border">
                {lang === 'vi' ? 'Cơ chế đặc thù' : 'Special mechanic'}
              </span>
            )}
          </div>

          {/* One-click resource claim buttons */}
          {(activeCls.bonusGoldHint || activeCls.bonusHpHint || activeCls.bonusXpHint) && (
            <div className="flex flex-wrap gap-1">
              {activeCls.bonusGoldHint && (
                <button
                  type="button"
                  onClick={() => onClaimGold(activeCls.bonusGoldHint!)}
                  className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-amber-border bg-amber-soft text-amber-accent cursor-pointer"
                >
                  +{activeCls.bonusGoldHint}g
                </button>
              )}
              {activeCls.bonusHpHint && (
                <button
                  type="button"
                  onClick={() => onClaimHp(activeCls.bonusHpHint!)}
                  className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-ok/45 bg-ok-soft text-ok cursor-pointer"
                >
                  +{activeCls.bonusHpHint} HP
                </button>
              )}
              {activeCls.bonusXpHint && (
                <button
                  type="button"
                  onClick={() => onClaimXp(activeCls.bonusXpHint!)}
                  className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-border-strong bg-canvas text-ink cursor-pointer"
                >
                  +{activeCls.bonusXpHint} XP
                </button>
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5 pt-1 border-t border-border/60">
            <button
              type="button"
              onClick={() => { setMode('pick'); setQuery(''); }}
              className="inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded border border-border bg-canvas text-ink-secondary hover:text-ink cursor-pointer"
            >
              <RefreshCw className="w-2.5 h-2.5" strokeWidth={1.75} />
              <span>{lang === 'vi' ? 'Đổi lõi' : 'Change'}</span>
            </button>
            <button
              type="button"
              onClick={() => { onRemoveAugmentAt(activeSlot); setActiveSlot(null); }}
              className="inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded border border-danger/40 bg-danger-soft text-danger cursor-pointer"
            >
              <Trash2 className="w-2.5 h-2.5" strokeWidth={1.75} />
              <span>{lang === 'vi' ? 'Xóa' : 'Remove'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Inline Smart-Fuzzy Augment Picker */}
      {activeSlot !== null && mode === 'pick' && (
        <div className="rounded-md border border-border-strong bg-elevated p-2 space-y-1.5 text-[11px]">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3 h-3 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search augments"
                placeholder={lang === 'vi' ? 'Tìm lõi (hỗ trợ gõ sai)...' : 'Fuzzy search augment...'}
                className="w-full h-7 pl-6 pr-2 rounded border border-border bg-canvas text-[11px] text-ink placeholder:text-ink-muted focus:outline-none focus:border-amber-border"
              />
            </div>
            <button
              type="button"
              onClick={() => setActiveSlot(null)}
              aria-label="Close augment picker"
              className="p-0.5 text-ink-muted hover:text-ink cursor-pointer"
            >
              <X className="w-3 h-3" strokeWidth={1.75} />
            </button>
          </div>

          <div className="space-y-0.5 max-h-48 overflow-y-auto pr-0.5">
            {pickResults.length === 0 ? (
              <div className="text-[10.5px] text-ink-muted py-2 text-center">
                {lang === 'vi' ? 'Không thấy lõi phù hợp.' : 'No matching augments.'}
              </div>
            ) : (
              pickResults.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    onSetAugmentAt(activeSlot, a.id);
                    setActiveSlot(null);
                    setQuery('');
                  }}
                  className="w-full flex items-center gap-1.5 px-1.5 py-1 rounded border border-transparent hover:border-amber-border hover:bg-canvas text-left cursor-pointer"
                >
                  <GameIcon src={a.icon} alt={a.name} size="xs" tierRing="border-border" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[10.5px] font-medium text-ink truncate">
                      {lang === 'vi' ? a.viName : a.name}
                    </div>
                    <div className="text-[9px] font-mono text-ink-muted truncate">{a.tier}</div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </section>
  );
}
