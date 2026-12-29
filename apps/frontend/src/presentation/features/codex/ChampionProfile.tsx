import { Lock, Plus, Compass, Sparkles } from 'lucide-react';
import type { ChampionEntity } from '../../../domain/entities/chat';
import { GameIcon } from '../../shared/GameIcon';

interface ChampionProfileProps {
  champion: ChampionEntity;
  onAddToBuilder?: (id: string) => void;
  onAskCoach?: (name: string) => void;
  onInspectEntity?: (query: string) => void;
}

const COST_BADGE: Record<number, string> = {
  1: 'border-border bg-canvas text-ink-secondary',
  2: 'border-[oklch(0.62_0.11_158/0.4)] bg-[oklch(0.62_0.11_158/0.12)] text-[oklch(0.8_0.09_158)]',
  3: 'border-[oklch(0.62_0.11_240/0.4)] bg-[oklch(0.62_0.11_240/0.12)] text-[oklch(0.8_0.08_240)]',
  4: 'border-[oklch(0.62_0.12_325/0.4)] bg-[oklch(0.62_0.12_325/0.12)] text-[oklch(0.82_0.08_325)]',
  5: 'border-amber-border bg-amber-soft text-amber-accent',
  7: 'border-amber-border bg-elevated text-amber-accent',
};

const COST_RING: Record<number, string> = {
  1: 'border-border',
  2: 'border-[oklch(0.62_0.11_158/0.55)]',
  3: 'border-[oklch(0.62_0.11_240/0.55)]',
  4: 'border-[oklch(0.62_0.12_325/0.55)]',
  5: 'border-amber-border',
  7: 'border-amber-accent',
};

const ROLE_LABEL: Record<string, string> = {
  carry: 'Carry',
  tank: 'Tank',
  support: 'Support',
  flex: 'Flex',
};

export function ChampionProfile({
  champion,
  onAddToBuilder,
  onAskCoach,
  onInspectEntity,
}: ChampionProfileProps) {
  const isSevenCost = champion.cost === 7;
  const costStyle = COST_BADGE[champion.cost] ?? COST_BADGE[1];
  const ringStyle = COST_RING[champion.cost] ?? 'border-border';
  const st = champion.stats;

  const statCells = st
    ? [
        { label: 'HP', value: st.hp != null ? String(st.hp) : 'Special' },
        { label: 'AD', value: st.ad != null ? String(st.ad) : '-' },
        { label: 'AS', value: st.as != null ? st.as.toFixed(2) : '-' },
        { label: 'ARM', value: st.armor != null ? String(st.armor) : '-' },
        { label: 'MR', value: st.mr != null ? String(st.mr) : '-' },
        { label: 'MANA', value: st.mana ?? '-' },
        { label: 'RNG', value: st.range != null ? String(st.range) : '-' },
        ...(st.critChance != null
          ? [{ label: 'CRIT', value: `${Math.round(st.critChance * 100)}%` }]
          : []),
      ]
    : [];

  return (
    <div
      className={`my-2.5 max-w-[540px] rounded-lg border bg-surface overflow-hidden ${
        isSevenCost ? 'border-amber-border' : 'border-border'
      }`}
    >
      {isSevenCost && <div className="prismatic-hairline w-full" aria-hidden="true" />}

      <div className="flex items-start justify-between gap-2 px-3 py-2.5 border-b border-border bg-elevated/45">
        <div className="flex items-center gap-2.5 min-w-0">
          <GameIcon src={champion.icon} alt={champion.name} size="md" tierRing={ringStyle} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-sm text-ink truncate">{champion.name}</span>
              <span className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded border tabular-nums ${costStyle}`}>
                {champion.cost}g
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-border bg-canvas text-ink-secondary">
                {champion.rawRole || ROLE_LABEL[champion.role] || champion.role}
              </span>
            </div>
            {champion.traits.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1">
                {champion.traits.map((t, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onInspectEntity?.(t.name)}
                    className="text-[11px] font-medium px-1.5 py-0.25 rounded border border-border bg-canvas text-ink-secondary hover:text-amber-accent hover:border-amber-border transition-colors duration-150 cursor-pointer"
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {(onAddToBuilder || onAskCoach) && (
          <div className="flex items-center gap-1 shrink-0">
            {onAddToBuilder && champion.id && (
              <button
                type="button"
                onClick={() => onAddToBuilder(champion.id!)}
                title="Add to Builder"
                className="inline-flex items-center gap-1 text-[10.5px] font-mono px-2 py-1 rounded border border-border bg-canvas text-ink-secondary hover:text-amber-accent hover:border-amber-border active:scale-[0.97] transition-[transform,colors] duration-150 cursor-pointer"
              >
                <Plus className="w-3 h-3" strokeWidth={1.75} />
                <span className="hidden sm:inline">Builder</span>
              </button>
            )}
            {onAskCoach && (
              <button
                type="button"
                onClick={() => onAskCoach(champion.name)}
                title="Ask Coach"
                className="inline-flex items-center gap-1 text-[10.5px] font-mono px-2 py-1 rounded border border-border bg-canvas text-ink-secondary hover:text-ink hover:border-border-strong active:scale-[0.97] transition-[transform,colors] duration-150 cursor-pointer"
              >
                <Compass className="w-3 h-3" strokeWidth={1.75} />
                <span className="hidden sm:inline">Coach</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* UnitStatsGrid (CommunityDragon exact client stats) */}
      {statCells.length > 0 && (
        <div
          className={`grid ${
            statCells.length >= 8 ? 'grid-cols-4 sm:grid-cols-8' : 'grid-cols-4 sm:grid-cols-7'
          } divide-x divide-y sm:divide-y-0 divide-border border-b border-border bg-canvas/55`}
        >
          {statCells.map((cell) => (
            <div key={cell.label} className="px-2 py-1.5 text-center">
              <div className="text-[9px] font-mono uppercase tracking-wider text-ink-muted">
                {cell.label}
              </div>
              <div className="text-[11px] font-mono font-medium text-ink tabular-nums">
                {cell.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {champion.specialNote && (
        <div className="px-3 py-1.5 border-b border-border bg-canvas/35 text-[11px] text-ink-muted">
          {champion.specialNote}
        </div>
      )}

      {/* Ability description & 1★/2★/3★(/4★) Scaling strip */}
      <div className="px-3 py-2 space-y-2">
        {champion.ability && (
          <div className="text-xs leading-relaxed">
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted mr-1.5">
              Ability
            </span>
            <span className="text-ink-secondary">{champion.ability}</span>
          </div>
        )}

        {champion.abilityScaling && champion.abilityScaling.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {champion.abilityScaling.map((row, idx) => (
              <div
                key={idx}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-border bg-canvas text-[11px]"
              >
                <span className="text-ink-muted">{row.label}</span>
                <span className="font-mono font-medium text-amber-accent tabular-nums">
                  {row.values}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* UnlockBadge for the 32 unlockable Set 19 units */}
      {champion.unlock && (
        <div className="flex items-start gap-2 px-3 py-2 border-t border-amber-border/40 bg-amber-soft/50 text-xs">
          <Lock className="w-3.5 h-3.5 text-amber-accent shrink-0 mt-0.5" strokeWidth={1.75} />
          <div className="min-w-0 leading-snug">
            <span className="font-mono text-[10px] uppercase tracking-wider text-amber-accent font-semibold mr-1.5">
              Unlock{champion.unlock.reqLevel ? ` · Lvl ${champion.unlock.reqLevel}+` : ''}
            </span>
            <span className="text-ink-secondary">{champion.unlock.quest}</span>
          </div>
        </div>
      )}

      {/* Catalyst -> Unlocks reverse bar */}
      {champion.unlocksUnits && champion.unlocksUnits.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-t border-border bg-elevated/35 text-xs">
          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-amber-accent font-semibold shrink-0">
            <Sparkles className="w-3 h-3" strokeWidth={1.75} />
            <span>Catalyst -&gt; Unlocks</span>
          </span>
          {champion.unlocksUnits.map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => onInspectEntity?.(u.name)}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-amber-border/50 bg-canvas text-ink hover:bg-amber-soft hover:text-amber-accent transition-colors duration-150 cursor-pointer"
            >
              <GameIcon src={u.icon} alt={u.name} size="xs" tierRing="border-amber-border/40" />
              <span className="font-medium text-[11px]">{u.name}</span>
              <span className="font-mono text-[10px] text-ink-muted tabular-nums">{u.cost}g</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
