import type { TraitEffectSummary, TraitUnitChip } from '../../../domain/entities/chat';
import { GameIcon } from '../../shared/GameIcon';

interface TraitCardProps {
  name: string;
  count: number;
  bonus: string;
  category?: string;
  icon?: string;
  breakpoints?: number[];
  effects?: TraitEffectSummary[];
  units?: TraitUnitChip[];
  onInspectEntity?: (query: string) => void;
}

const COST_TEXT: Record<number, string> = {
  1: 'border-border',
  2: 'border-[oklch(0.62_0.11_158/0.5)]',
  3: 'border-[oklch(0.62_0.11_240/0.5)]',
  4: 'border-[oklch(0.62_0.12_325/0.5)]',
  5: 'border-amber-border',
  7: 'border-amber-accent',
};

export function TraitCard({
  name,
  count,
  bonus,
  category,
  icon,
  breakpoints,
  effects,
  units,
  onInspectEntity,
}: TraitCardProps) {
  return (
    <div className="my-2.5 max-w-[540px] rounded-lg border border-border bg-surface overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-border bg-elevated/45">
        <div className="flex items-center gap-2 min-w-0">
          <GameIcon src={icon} alt={name} size="sm" tierRing="border-border-strong" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-sm text-ink truncate">{name}</span>
              {category && (
                <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-border bg-canvas text-ink-muted shrink-0">
                  {category.replace('_', ' ')}
                </span>
              )}
            </div>
          </div>
        </div>
        <span className="font-mono tabular-nums text-[11px] font-medium px-2 py-0.5 rounded border border-amber-border bg-amber-soft text-amber-accent shrink-0">
          {breakpoints && breakpoints.length > 0 ? breakpoints.join(' / ') : count}
        </span>
      </div>

      {bonus && (
        <div className="px-3 py-2 text-xs text-ink-secondary leading-relaxed border-b border-border/70">
          {bonus}
        </div>
      )}

      {effects && effects.length > 0 && (
        <div className="divide-y divide-border/60 border-b border-border/70 bg-canvas/35">
          {effects.map((eff, i) => (
            <div key={i} className="flex items-start gap-2 px-3 py-1.5 text-xs">
              <span className="font-mono tabular-nums text-[10px] font-semibold px-1.5 py-0.5 rounded border border-border bg-surface text-amber-accent shrink-0 mt-0.5">
                {eff.minUnits}
              </span>
              <span className="text-ink-secondary leading-snug">{eff.text}</span>
            </div>
          ))}
        </div>
      )}

      {units && units.length > 0 && (
        <div className="px-3 py-2">
          <div className="text-[10px] font-mono uppercase tracking-wider text-ink-muted mb-1.5 tabular-nums">
            Roster ({units.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {units.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => onInspectEntity?.(u.name)}
                className={`inline-flex items-center gap-1.5 pr-2 pl-0.5 py-0.5 rounded border bg-canvas hover:bg-elevated transition-colors duration-150 cursor-pointer ${COST_TEXT[u.cost] ?? 'border-border'}`}
              >
                <GameIcon src={u.icon} alt={u.name} size="xs" tierRing="border-transparent" />
                <span className="text-[11px] text-ink font-medium">{u.name}</span>
                <span className="font-mono text-[9.5px] text-ink-muted tabular-nums">{u.cost}g</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
