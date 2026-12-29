interface TraitCardProps {
  name: string;
  count: number;
  bonus: string;
}

export function TraitCard({ name, count, bonus }: TraitCardProps) {
  const tierClass =
    count >= 6
      ? 'border-amber-border bg-amber-soft text-amber-accent'
      : count >= 3
      ? 'border-border-strong bg-elevated text-ink'
      : 'border-border bg-canvas text-ink-secondary';

  return (
    <div className="my-2 max-w-[380px] rounded-lg border border-border bg-surface px-3.5 py-2.5">
      <div className="flex items-center gap-2 mb-1">
        <span className="font-semibold text-sm text-ink">{name}</span>
        <span className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded border ${tierClass}`}>
          {count}
        </span>
      </div>
      {bonus && <p className="text-xs text-ink-secondary leading-relaxed">{bonus}</p>}
    </div>
  );
}
