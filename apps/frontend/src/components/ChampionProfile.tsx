import { Lock } from 'lucide-react';
import type { ChampionEntity } from '../api/types';

const COST_BADGE: Record<number, { text: string; border: string; bg: string }> = {
  1: { text: 'text-[oklch(0.76_0.01_255)]', border: 'border-[oklch(0.36_0.012_255)]', bg: 'bg-[oklch(0.24_0.01_255)]' },
  2: { text: 'text-[oklch(0.76_0.11_158)]', border: 'border-[oklch(0.55_0.09_158/0.45)]', bg: 'bg-[oklch(0.55_0.09_158/0.12)]' },
  3: { text: 'text-[oklch(0.75_0.10_235)]', border: 'border-[oklch(0.58_0.09_235/0.45)]', bg: 'bg-[oklch(0.58_0.09_235/0.12)]' },
  4: { text: 'text-[oklch(0.76_0.09_310)]', border: 'border-[oklch(0.58_0.08_310/0.45)]', bg: 'bg-[oklch(0.58_0.08_310/0.12)]' },
  5: { text: 'text-amber-accent', border: 'border-amber-border', bg: 'bg-amber-soft' },
  7: { text: 'text-[oklch(0.84_0.11_205)]', border: 'border-[oklch(0.74_0.1_215/0.45)]', bg: 'bg-[oklch(0.74_0.1_215/0.12)]' },
};

const ROLE_LABELS: Record<string, string> = {
  carry: 'Carry',
  tank: 'Tank',
  support: 'Support',
  flex: 'Flex',
};

interface ChampionProfileProps {
  champion: ChampionEntity;
}

export function ChampionProfile({ champion }: ChampionProfileProps) {
  const costStyle = COST_BADGE[champion.cost] ?? COST_BADGE[1];
  const roleLabel = ROLE_LABELS[champion.role] ?? 'Flex';
  const isSevenCost = champion.cost === 7;
  const st = champion.stats;

  const statCells = st
    ? [
        { label: 'HP', value: st.hp === null ? 'Untargetable' : st.hp !== undefined ? String(st.hp) : '-' },
        { label: 'AD', value: st.ad !== undefined ? String(st.ad) : '-' },
        { label: 'AS', value: st.as !== undefined ? st.as.toFixed(2) : '-' },
        { label: 'ARM', value: st.armor !== undefined ? String(st.armor) : '-' },
        { label: 'MR', value: st.mr !== undefined ? String(st.mr) : '-' },
        { label: 'MANA', value: st.mana ?? '-' },
        { label: 'RNG', value: st.range !== undefined ? String(st.range) : '-' },
      ]
    : [];

  return (
    <div
      className={`my-2 max-w-[520px] rounded-lg border bg-surface overflow-hidden ${
        isSevenCost ? 'border-border-strong' : 'border-border'
      }`}
    >
      {isSevenCost && <div className="prismatic-hairline w-full" aria-hidden="true" />}

      <div className="px-3.5 py-2.5">
        <div className="flex items-center gap-2 mb-2">
          <span className="font-semibold text-sm text-ink">{champion.name}</span>
          <span
            className={`text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded border ${costStyle.text} ${costStyle.border} ${costStyle.bg}`}
          >
            {champion.cost}-cost
          </span>
          {champion.unlock && (
            <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border border-amber-border bg-amber-soft text-amber-accent">
              <Lock className="w-2.5 h-2.5" strokeWidth={2} />
              Unlock
            </span>
          )}
          <span className="ml-auto text-[11px] font-mono uppercase tracking-wider text-ink-muted">
            {roleLabel}
          </span>
        </div>

        {champion.traits.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2">
            {champion.traits.map((t, i) => (
              <span
                key={i}
                className="text-[11px] px-2 py-0.5 rounded border border-border bg-canvas text-ink-secondary font-medium tabular-nums"
              >
                {t.name} {t.count > 0 ? t.count : ''}
              </span>
            ))}
          </div>
        )}

        {champion.ability && (
          <p className="text-xs text-ink-secondary leading-relaxed">
            <span className="text-ink-muted font-medium">Ability: </span>
            {champion.ability}
          </p>
        )}
      </div>

      {/* Exact CDragon UnitStatsGrid */}
      {statCells.length > 0 && (
        <div className="grid grid-cols-4 sm:grid-cols-7 border-t border-border bg-canvas/55 divide-x divide-y sm:divide-y-0 divide-border">
          {statCells.map((cell) => (
            <div key={cell.label} className="px-2 py-1.5 text-center">
              <div className="text-[9px] font-mono uppercase tracking-wider text-ink-muted">
                {cell.label}
              </div>
              <div className="text-xs font-mono tabular-nums text-ink font-medium truncate">
                {cell.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Set 19 UnlockBadge */}
      {champion.unlock && (
        <div className="px-3.5 py-2 border-t border-border bg-amber-soft/35 flex items-start gap-2 text-xs">
          <Lock className="w-3.5 h-3.5 text-amber-accent shrink-0 mt-0.5" strokeWidth={1.75} />
          <div className="min-w-0 leading-snug">
            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
              {champion.unlock.reqLevel ? (
                <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.2 rounded border border-amber-border bg-canvas text-amber-accent">
                  Req. Lvl {champion.unlock.reqLevel}+
                </span>
              ) : (
                <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.2 rounded border border-border bg-canvas text-ink-secondary">
                  Any Level
                </span>
              )}
              {champion.unlock.category && (
                <span className="text-[10px] font-mono text-ink-muted">
                  {champion.unlock.category}
                </span>
              )}
            </div>
            <p className="text-ink-secondary">{champion.unlock.quest}</p>
          </div>
        </div>
      )}
    </div>
  );
}
