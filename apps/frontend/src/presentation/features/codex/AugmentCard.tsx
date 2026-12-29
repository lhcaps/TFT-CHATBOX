import { GameIcon } from '../../shared/GameIcon';

interface AugmentCardProps {
  name: string;
  tier: 'Silver' | 'Gold' | 'Prismatic';
  effect: string;
  icon?: string;
  isHero?: boolean;
  isPrismaticTour?: boolean;
  relatedChampions?: string[];
  onInspectEntity?: (query: string) => void;
}

const TIER_STYLES: Record<'Silver' | 'Gold' | 'Prismatic', { border: string; badge: string }> = {
  Silver: {
    border: 'border-border-strong',
    badge: 'border-border-strong bg-elevated text-ink-secondary',
  },
  Gold: {
    border: 'border-amber-border',
    badge: 'border-amber-border bg-amber-soft text-amber-accent',
  },
  Prismatic: {
    border: 'border-[oklch(0.72_0.09_215/0.55)]',
    badge: 'border-[oklch(0.72_0.09_215/0.45)] bg-[oklch(0.72_0.09_215/0.12)] text-[oklch(0.84_0.07_215)]',
  },
};

export function AugmentCard({
  name,
  tier,
  effect,
  icon,
  isHero,
  isPrismaticTour,
  relatedChampions,
  onInspectEntity,
}: AugmentCardProps) {
  const style = TIER_STYLES[tier] ?? TIER_STYLES.Silver;

  return (
    <div className={`my-2 max-w-[540px] rounded-lg border bg-surface overflow-hidden ${style.border}`}>
      {isPrismaticTour && <div className="prismatic-hairline w-full" aria-hidden="true" />}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-border bg-elevated/45">
        <div className="flex items-center gap-2 min-w-0">
          <GameIcon src={icon} alt={name} size="sm" tierRing={style.border} />
          <span className="font-semibold text-sm text-ink truncate">{name}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {isHero && (
            <span className="font-mono text-[9.5px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-amber-border bg-amber-soft text-amber-accent">
              Hero
            </span>
          )}
          {isPrismaticTour && (
            <span className="font-mono text-[9.5px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-border-strong bg-canvas text-ink">
              Tour
            </span>
          )}
          <span className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded border ${style.badge}`}>
            {tier}
          </span>
        </div>
      </div>

      <div className="px-3 py-2 text-xs">
        <p className="text-ink-secondary leading-relaxed">{effect}</p>
        {relatedChampions && relatedChampions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 mt-2 pt-2 border-t border-border">
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Units</span>
            {relatedChampions.map((c, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onInspectEntity?.(c)}
                className="px-1.5 py-0.5 rounded border border-border bg-canvas text-ink hover:text-amber-accent transition-colors duration-150 cursor-pointer"
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
