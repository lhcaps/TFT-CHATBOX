import type { ItemEntity } from '../api/types';

const CATEGORY_STYLES: Record<string, string> = {
  AD: 'border-[oklch(0.62_0.14_25/0.4)] bg-[oklch(0.62_0.14_25/0.12)] text-[oklch(0.8_0.1_25)]',
  AP: 'border-[oklch(0.62_0.11_240/0.4)] bg-[oklch(0.62_0.11_240/0.12)] text-[oklch(0.8_0.08_240)]',
  Tank: 'border-[oklch(0.62_0.11_158/0.4)] bg-[oklch(0.62_0.11_158/0.12)] text-[oklch(0.8_0.09_158)]',
  Support: 'border-[oklch(0.62_0.08_195/0.4)] bg-[oklch(0.62_0.08_195/0.12)] text-[oklch(0.8_0.07_195)]',
};

interface ItemCardProps {
  item: ItemEntity;
}

export function ItemCard({ item }: ItemCardProps) {
  const badgeClass = CATEGORY_STYLES[item.category] ?? CATEGORY_STYLES.Support;

  return (
    <div className="my-2 max-w-[400px] rounded-lg border border-border bg-surface px-3.5 py-2.5">
      <div className="flex items-center gap-2 mb-1.5">
        <span className="font-semibold text-sm text-ink">{item.name}</span>
        <span className={`font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border ${badgeClass}`}>
          {item.category}
        </span>
      </div>

      {item.recipe && item.recipe.length > 0 && (
        <div className="text-xs text-ink-secondary mb-1.5">
          <span className="text-ink-muted">Recipe: </span>
          {item.recipe.join(' + ')}
        </div>
      )}

      {item.stats.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-1.5">
          {item.stats.map((stat, i) => (
            <span
              key={i}
              className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded border border-border bg-canvas text-ink-secondary"
            >
              {stat}
            </span>
          ))}
        </div>
      )}

      {item.effect && (
        <p className="text-xs text-ink-secondary leading-relaxed">{item.effect}</p>
      )}
    </div>
  );
}
