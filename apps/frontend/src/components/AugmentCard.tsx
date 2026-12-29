const TIER_STYLES: Record<string, string> = {
  Silver: 'border-border-strong bg-elevated text-ink-secondary',
  Gold: 'border-amber-border bg-amber-soft text-amber-accent',
  Prismatic: 'border-[oklch(0.62_0.08_310/0.45)] bg-[oklch(0.62_0.08_310/0.14)] text-[oklch(0.8_0.07_310)]',
};

interface AugmentCardProps {
  name: string;
  tier: 'Silver' | 'Gold' | 'Prismatic';
  effect: string;
  relatedChampions?: string[];
}

export function AugmentCard({ name, tier, effect, relatedChampions }: AugmentCardProps) {
  const badgeClass = TIER_STYLES[tier] ?? TIER_STYLES.Silver;

  return (
    <div className="my-2 max-w-[400px] rounded-lg border border-border bg-surface px-3.5 py-2.5">
      <div className="flex items-center gap-2 mb-1.5">
        <span className="font-semibold text-sm text-ink">{name}</span>
        <span className={`font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border ${badgeClass}`}>
          {tier}
        </span>
      </div>

      {effect && <p className="text-xs text-ink-secondary leading-relaxed mb-2">{effect}</p>}

      {relatedChampions && relatedChampions.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {relatedChampions.map((champ, i) => (
            <span
              key={i}
              className="text-[11px] px-1.5 py-0.5 rounded border border-border bg-canvas text-ink-secondary"
            >
              {champ}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
