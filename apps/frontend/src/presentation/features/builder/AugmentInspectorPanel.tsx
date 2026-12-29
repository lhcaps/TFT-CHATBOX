import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RefreshCw, Search, Trash2, X } from 'lucide-react';
import type { UiLang } from '../../../domain/entities/tft';
import type { ClassifiedAugment } from '../../../domain/rules/augmentClassifier';
import type { BuilderIndex } from '../../../domain/rules/boardRules';
import { smartSearch } from '../../../domain/rules/smartSearch';
import { GameIcon } from '../../shared/GameIcon';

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
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const slotRefs = useRef<Array<HTMLButtonElement | null>>([null, null, null]);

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
    const el = slotRefs.current[slotIdx];
    setAnchorRect(el ? el.getBoundingClientRect() : null);
    setActiveSlot(slotIdx);
    setQuery('');
    setMode(augments[slotIdx] ? 'inspect' : 'pick');
  };

  // Portal-safe viewport-clamped popover coordinates
  const popWidth = 300;
  const estHeight = mode === 'pick' ? 310 : 240;
  const popLeft = anchorRect
    ? Math.max(8, Math.min(anchorRect.right - popWidth, window.innerWidth - popWidth - 8))
    : 8;
  const popTop = anchorRect
    ? anchorRect.bottom + estHeight + 12 > window.innerHeight
      ? Math.max(8, anchorRect.top - estHeight - 8)
      : Math.max(8, anchorRect.bottom + 8)
    : 80;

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
              className={`p-1 rounded border flex flex-col items-center gap-0.5 cursor-pointer transition-colors duration-150 ${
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
              className={`relative min-h-[52px] rounded border flex flex-col items-center justify-center gap-0.5 font-mono ui-text-xs cursor-pointer transition-colors duration-150 ${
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

      {/* Portal-Safe Augment Inspector / Smart Picker */}
      {activeSlot !== null &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            style={{ position: 'fixed', left: popLeft, top: popTop, width: popWidth, zIndex: 80 }}
            className="rounded-lg border border-border-strong bg-elevated p-2.5 space-y-2 shadow-2xl ui-text-xs"
          >
            {mode === 'inspect' && activeAug && activeCls ? (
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
                  <button
                    type="button"
                    onClick={() => setActiveSlot(null)}
                    aria-label="Close augment inspector"
                    className="p-1 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </div>

                <p className="text-ink-secondary leading-snug max-h-24 overflow-y-auto">
                  {lang === 'vi' ? (activeAug.viDesc || activeAug.desc) : activeAug.desc}
                </p>

                <div className="flex flex-wrap gap-1">
                  {activeCls.interestCapOverride && (
                    <span className="font-mono px-1.5 py-0.5 rounded bg-amber-soft text-amber-accent border border-amber-border/60">
                      Cap: {activeCls.interestCapOverride * 10}g ({activeCls.interestCapOverride}g/v)
                    </span>
                  )}
                  {activeCls.noInterest && (
                    <span className="font-mono px-1.5 py-0.5 rounded bg-warn-soft text-warn border border-warn/40">
                      {lang === 'vi' ? 'Không lợi tức' : 'No interest'}
                    </span>
                  )}
                  {activeCls.grantsTraitId && (
                    <span className="font-mono px-1.5 py-0.5 rounded bg-ok-soft text-ok border border-ok/40">
                      +1 {index.traitsById.get(activeCls.grantsTraitId)?.viName ?? activeCls.grantsTraitId}
                    </span>
                  )}
                  {activeCls.isSpecialMechanic && (
                    <span className="font-mono px-1.5 py-0.5 rounded bg-canvas text-ink-muted border border-border">
                      {lang === 'vi' ? 'Cơ chế đặc thù' : 'Special mechanic'}
                    </span>
                  )}
                </div>

                {(activeCls.bonusGoldHint || activeCls.bonusHpHint || activeCls.bonusXpHint) && (
                  <div className="flex flex-wrap gap-1">
                    {activeCls.bonusGoldHint && (
                      <button
                        type="button"
                        onClick={() => onClaimGold(activeCls.bonusGoldHint!)}
                        className="ui-btn px-2 rounded border border-amber-border bg-amber-soft text-amber-accent font-mono cursor-pointer"
                      >
                        +{activeCls.bonusGoldHint}g
                      </button>
                    )}
                    {activeCls.bonusHpHint && (
                      <button
                        type="button"
                        onClick={() => onClaimHp(activeCls.bonusHpHint!)}
                        className="ui-btn px-2 rounded border border-ok/45 bg-ok-soft text-ok font-mono cursor-pointer"
                      >
                        +{activeCls.bonusHpHint} HP
                      </button>
                    )}
                    {activeCls.bonusXpHint && (
                      <button
                        type="button"
                        onClick={() => onClaimXp(activeCls.bonusXpHint!)}
                        className="ui-btn px-2 rounded border border-border-strong bg-canvas text-ink font-mono cursor-pointer"
                      >
                        +{activeCls.bonusXpHint} XP
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1.5 pt-1.5 border-t border-border/60">
                  <button
                    type="button"
                    onClick={() => { setMode('pick'); setQuery(''); }}
                    className="ui-btn gap-1 px-2.5 rounded border border-border bg-canvas text-ink-secondary hover:text-ink font-mono cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" strokeWidth={1.75} />
                    <span>{lang === 'vi' ? 'Đổi lõi' : 'Change'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { onRemoveAugmentAt(activeSlot); setActiveSlot(null); }}
                    className="ui-btn gap-1 px-2.5 rounded border border-danger/40 bg-danger-soft text-danger font-mono cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" strokeWidth={1.75} />
                    <span>{lang === 'vi' ? 'Xóa' : 'Remove'}</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
                    <input
                      type="text"
                      autoFocus
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      aria-label="Search augments"
                      placeholder={lang === 'vi' ? 'Tìm lõi...' : 'Search augments...'}
                      className="w-full h-8 pl-7 pr-2 rounded border border-border bg-canvas ui-text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-amber-border"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSlot(null)}
                    aria-label="Close augment picker"
                    className="p-1 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </div>

                <div className="space-y-0.5 max-h-56 overflow-y-auto pr-0.5">
                  {pickResults.length === 0 ? (
                    <div className="text-ink-muted py-3 text-center">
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
                        className="w-full flex items-center gap-2 px-1.5 py-1.5 rounded border border-transparent hover:border-amber-border hover:bg-canvas text-left cursor-pointer"
                      >
                        <GameIcon src={a.icon} alt={a.name} size="sm" tierRing="border-border" />
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-ink truncate">
                            {lang === 'vi' ? a.viName : a.name}
                          </div>
                          <div className="text-[11px] font-mono text-ink-muted truncate">{a.tier}</div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </>
            )}
          </div>,
          document.body,
        )}
    </section>
  );
}
