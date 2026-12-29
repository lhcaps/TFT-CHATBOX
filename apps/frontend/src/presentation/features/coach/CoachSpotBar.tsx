import { useState } from 'react';
import { ChevronDown, ChevronUp, Compass, Layers, X } from 'lucide-react';
import { Button } from '../../shared/ui/button';
import type { CoachSpotState } from '../../../domain/entities/chat';
import type { UiLang } from '../../../domain/entities/tft';
import type { Set19FullData } from '../../../infrastructure/loaders/set19FullLoader';
import { GameIcon } from '../../shared/GameIcon';

interface CoachSpotBarProps {
  spot: CoachSpotState;
  onChange: (next: CoachSpotState) => void;
  onEvaluate: () => void;
  data: Set19FullData | null;
  lang: UiLang;
  importedBoardIds: string[];
  onClearImportedBoard: () => void;
  disabled?: boolean;
}

const STAGES: Array<CoachSpotState['stage']> = ['2-1', '3-2', '4-2', '5-1'];

const TEMPOS: Array<{ id: CoachSpotState['tempo']; en: string; vi: string }> = [
  { id: 'win', en: 'Win', vi: 'Thắng' },
  { id: 'loss', en: 'Loss', vi: 'Thua' },
  { id: 'low_hp', en: 'Low HP', vi: 'Thấp máu' },
  { id: 'rich', en: 'Rich', vi: 'Nhiều vàng' },
  { id: 'contested', en: 'Contested', vi: 'Bị tranh' },
];

const PLAYSTYLES: Array<{ id: CoachSpotState['playstyle']; en: string; vi: string }> = [
  { id: 'fast8', en: 'Fast 8', vi: 'Fast 8' },
  { id: 'reroll', en: 'Reroll', vi: 'Reroll' },
  { id: 'flex', en: 'Flex', vi: 'Flex' },
  { id: 'cap7', en: 'Cap 7-Cost', vi: 'Cap 7-Tiền' },
];

export function CoachSpotBar({
  spot,
  onChange,
  onEvaluate,
  data,
  lang,
  importedBoardIds,
  onClearImportedBoard,
  disabled,
}: CoachSpotBarProps) {
  const [expanded, setExpanded] = useState(true);
  const components = (data?.items ?? []).filter((i) => i.tier === 'component');

  const toggleComponent = (id: string) => {
    if (spot.components.length >= 4) return;
    onChange({ ...spot, components: [...spot.components, id] });
  };

  const removeComponentAt = (index: number) => {
    const next = [...spot.components];
    next.splice(index, 1);
    onChange({ ...spot, components: next });
  };

  return (
    <div className="shrink-0 border-t border-border bg-sidebar/90 px-3 sm:px-6 py-2">
      <div className="chat-lane">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-ink-secondary hover:text-ink cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-amber-accent" strokeWidth={1.75} />
            <span>{lang === 'vi' ? 'Bối cảnh trận đấu' : 'Coach Spot Selector'}</span>
            <span className="text-ink-muted">
              ({spot.stage} · {spot.tempo} · {spot.playstyle})
            </span>
            {expanded ? (
              <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.75} />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.75} />
            )}
          </button>

          <div className="flex items-center gap-2">
            {importedBoardIds.length > 0 && (
              <span className="inline-flex items-center gap-1 font-mono text-[10.5px] px-2 py-0.5 rounded border border-amber-border bg-amber-soft text-amber-accent">
                <Layers className="w-3 h-3" strokeWidth={1.75} />
                <span>
                  {lang === 'vi'
                    ? `Từ Builder: ${importedBoardIds.length} tướng`
                    : `Board: ${importedBoardIds.length} units`}
                </span>
                <button
                  type="button"
                  onClick={onClearImportedBoard}
                  aria-label="Clear imported board"
                  className="ml-0.5 hover:text-ink cursor-pointer"
                >
                  <X className="w-3 h-3" strokeWidth={1.75} />
                </button>
              </span>
            )}

            <Button
              type="button"
              size="sm"
              disabled={disabled}
              onClick={onEvaluate}
              className="h-7 px-3 text-xs"
            >
              {lang === 'vi' ? 'Phân tích Spot' : 'Evaluate Spot'}
            </Button>
          </div>
        </div>

        {expanded && (
          <div className="mt-2 pt-2 border-t border-border/70 space-y-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {/* Stage */}
              <div className="flex items-center gap-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-ink-muted mr-1">
                  {lang === 'vi' ? 'Vòng' : 'Stage'}
                </span>
                {STAGES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onChange({ ...spot, stage: st })}
                    className={`font-mono tabular-nums text-[11px] px-2 py-0.5 rounded border cursor-pointer ${
                      spot.stage === st
                        ? 'border-amber-border bg-amber-soft text-amber-accent font-medium'
                        : 'border-border bg-canvas text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              {/* Tempo */}
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-ink-muted mr-1">
                  {lang === 'vi' ? 'Nhịp' : 'Tempo'}
                </span>
                {TEMPOS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onChange({ ...spot, tempo: t.id })}
                    className={`text-[11px] px-2 py-0.5 rounded border cursor-pointer ${
                      spot.tempo === t.id
                        ? 'border-amber-border bg-amber-soft text-amber-accent font-medium'
                        : 'border-border bg-canvas text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {lang === 'vi' ? t.vi : t.en}
                  </button>
                ))}
              </div>

              {/* Playstyle */}
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-ink-muted mr-1">
                  {lang === 'vi' ? 'Hướng' : 'Plan'}
                </span>
                {PLAYSTYLES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChange({ ...spot, playstyle: p.id })}
                    className={`text-[11px] px-2 py-0.5 rounded border cursor-pointer ${
                      spot.playstyle === p.id
                        ? 'border-amber-border bg-amber-soft text-amber-accent font-medium'
                        : 'border-border bg-canvas text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {lang === 'vi' ? p.vi : p.en}
                  </button>
                ))}
              </div>
            </div>

            {/* 4-slot Component Bag */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-ink-muted">
                {lang === 'vi' ? 'Mảnh đồ (tối đa 4)' : 'Component Bag (max 4)'}
              </span>
              <div className="flex items-center gap-1">
                {[0, 1, 2, 3].map((slotIdx) => {
                  const cid = spot.components[slotIdx];
                  const item = cid ? components.find((c) => c.id === cid) : null;
                  return item ? (
                    <button
                      key={slotIdx}
                      type="button"
                      onClick={() => removeComponentAt(slotIdx)}
                      title={`Remove ${lang === 'vi' ? item.viName : item.name}`}
                      className="relative rounded border border-amber-border bg-canvas hover:border-danger cursor-pointer"
                    >
                      <GameIcon src={item.icon} alt={item.name} size="sm" tierRing="border-transparent" />
                    </button>
                  ) : (
                    <div
                      key={slotIdx}
                      className="w-7 h-7 rounded border border-dashed border-border bg-canvas/50 flex items-center justify-center text-[10px] text-ink-muted"
                    >
                      +
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {components.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={spot.components.length >= 4}
                    onClick={() => toggleComponent(c.id)}
                    title={lang === 'vi' ? c.viName : c.name}
                    className="rounded border border-border bg-canvas hover:border-amber-border disabled:opacity-40 transition-colors duration-150 cursor-pointer"
                  >
                    <GameIcon src={c.icon} alt={c.name} size="xs" tierRing="border-transparent" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
