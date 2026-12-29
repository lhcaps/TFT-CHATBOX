import type { ItemEntity } from '../../../domain/entities/chat';
import { GameIcon } from '../../shared/GameIcon';

interface ItemCardProps {
  item: ItemEntity;
  onInspectEntity?: (query: string) => void;
}

const CAT_BADGE: Record<string, string> = {
  AD: 'border-[oklch(0.62_0.14_25/0.4)] bg-[oklch(0.62_0.14_25/0.12)] text-[oklch(0.8_0.1_25)]',
  AP: 'border-[oklch(0.62_0.11_240/0.4)] bg-[oklch(0.62_0.11_240/0.12)] text-[oklch(0.8_0.08_240)]',
  Tank: 'border-[oklch(0.62_0.11_158/0.4)] bg-[oklch(0.62_0.11_158/0.12)] text-[oklch(0.8_0.09_158)]',
  Support: 'border-amber-border bg-amber-soft text-amber-accent',
  Emblem: 'border-amber-border bg-elevated text-amber-accent',
};

const TIER_BADGE: Record<string, string> = {
  component: 'border-border bg-canvas text-ink-secondary',
  combined: 'border-border-strong bg-elevated text-ink',
  radiant: 'border-amber-border bg-amber-soft text-amber-accent',
  artifact: 'border-[oklch(0.68_0.1_65/0.45)] bg-[oklch(0.68_0.1_65/0.12)] text-[oklch(0.82_0.09_70)]',
  emblem: 'border-[oklch(0.62_0.1_195/0.45)] bg-[oklch(0.62_0.1_195/0.12)] text-[oklch(0.8_0.08_195)]',
};

export function ItemCard({ item, onInspectEntity }: ItemCardProps) {
  const catStyle = CAT_BADGE[item.category] ?? CAT_BADGE.Support;
  const tierStyle = item.tier ? TIER_BADGE[item.tier] ?? TIER_BADGE.combined : null;

  return (
    <div className="my-2.5 max-w-[540px] rounded-lg border border-border bg-surface overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-border bg-elevated/45">
        <div className="flex items-center gap-2 min-w-0">
          <GameIcon src={item.icon} alt={item.name} size="sm" tierRing={item.tier === 'radiant' ? 'border-amber-border' : 'border-border-strong'} />
          <div className="min-w-0">
            <span className="font-semibold text-sm text-ink truncate block">{item.name}</span>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {item.tier && tierStyle && (
            <span className={`font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border ${tierStyle}`}>
              {item.tier}
            </span>
          )}
          <span className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded border ${catStyle}`}>
            {item.category}
          </span>
        </div>
      </div>

      <div className="px-3 py-2 space-y-2 text-xs">
        {item.stats.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {item.stats.map((stat, i) => (
              <span
                key={i}
                className="font-mono tabular-nums text-[11px] px-2 py-0.5 rounded border border-border bg-canvas text-ink"
              >
                {stat}
              </span>
            ))}
          </div>
        )}

        {item.effect && (
          <p className="text-ink-secondary leading-relaxed">{item.effect}</p>
        )}

        {item.recipe && item.recipe.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border text-ink-muted">
            <span className="font-mono text-[10px] uppercase tracking-wider">Recipe</span>
            {item.recipe.map((comp, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onInspectEntity?.(comp)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-border bg-canvas text-ink-secondary hover:text-amber-accent hover:border-amber-border transition-colors duration-150 cursor-pointer"
              >
                {comp}
              </button>
            ))}
          </div>
        )}

        {item.bestHolders && item.bestHolders.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/60 text-ink-muted">
            <span className="font-mono text-[10px] uppercase tracking-wider">Holders</span>
            {item.bestHolders.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => onInspectEntity?.(h)}
                className="px-1.5 py-0.5 rounded border border-border bg-canvas text-ink-secondary hover:text-ink transition-colors duration-150 cursor-pointer"
              >
                {h}
              </button>
            ))}
          </div>
        )}

        {/* Reverse-craft matrix for base Components */}
        {item.crafts && item.crafts.length > 0 && (
          <div className="pt-2 border-t border-border">
            <div className="font-mono text-[10px] uppercase tracking-wider text-ink-muted mb-1.5 tabular-nums">
              Crafts into ({item.crafts.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {item.crafts.map((cr) => (
                <button
                  key={cr.id}
                  type="button"
                  onClick={() => onInspectEntity?.(cr.name)}
                  className="flex items-center gap-2 px-2 py-1.5 rounded border border-border bg-canvas hover:bg-elevated hover:border-border-strong text-left transition-colors duration-150 cursor-pointer"
                >
                  <GameIcon src={cr.icon} alt={cr.name} size="xs" tierRing="border-border" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11.5px] font-medium text-ink truncate">{cr.name}</div>
                    <div className="text-[10px] text-ink-muted truncate">+ {cr.partnerName}</div>
                  </div>
                  {cr.tier === 'emblem' && (
                    <span className="font-mono text-[9px] uppercase px-1 py-0.5 rounded border border-border bg-surface text-ink-secondary shrink-0">
                      EMB
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
