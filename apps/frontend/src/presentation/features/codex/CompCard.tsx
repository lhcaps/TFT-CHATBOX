import { LayoutGrid } from 'lucide-react';

export interface CompTrait {
  name: string;
  count: number;
}

export interface CompCardProps {
  compName: string;
  tier: 'S' | 'A' | 'B';
  top4Rate: string;
  avgPlace: string;
  carry: string;
  items: string[];
  units: string[];
  traits: CompTrait[];
  onOpenInBuilder?: (compName: string, units: string[], items: string[]) => void;
}

const AD_ITEMS = new Set([
  'Giant Slayer', 'Bloodthirster', 'Infinity Edge', 'Rageblade',
  "Runaan's Hurricane", 'Deathblade', 'Hextech Gunblade', 'Mortal Reminder',
  'Rapid Firecannon', "Titan's Resolve",
]);

const AP_ITEMS = new Set([
  "Rabadon's Deathcap", 'Morellonomicon', "Luden's Tempest",
  'Statikk Shiv', 'Jeweled Gauntlet', 'Adaptive Helm',
]);

const TANK_ITEMS = new Set([
  "Warmog's Armor", 'Bramble Vest', 'Gargoyle Stoneplate',
  "Dragon's Claw", 'Steadfast Heart',
]);

function getItemTag(raw: string): { label: string; cls: string } {
  const name = raw.replace(/\[|\]/g, '').trim();
  if (AD_ITEMS.has(name)) {
    return { label: 'AD', cls: 'border-[oklch(0.62_0.14_25/0.4)] bg-[oklch(0.62_0.14_25/0.12)] text-[oklch(0.8_0.1_25)]' };
  }
  if (AP_ITEMS.has(name)) {
    return { label: 'AP', cls: 'border-[oklch(0.62_0.11_240/0.4)] bg-[oklch(0.62_0.11_240/0.12)] text-[oklch(0.8_0.08_240)]' };
  }
  if (TANK_ITEMS.has(name)) {
    return { label: 'Tank', cls: 'border-[oklch(0.62_0.11_158/0.4)] bg-[oklch(0.62_0.11_158/0.12)] text-[oklch(0.8_0.09_158)]' };
  }
  return { label: '', cls: 'border-border bg-canvas text-ink-secondary' };
}

const TIER_STYLES: Record<'S' | 'A' | 'B', { badge: string; border: string }> = {
  S: { badge: 'border-amber-border bg-amber-soft text-amber-accent', border: 'border-amber-border' },
  A: { badge: 'border-border-strong bg-elevated text-ink', border: 'border-border' },
  B: { badge: 'border-border bg-canvas text-ink-secondary', border: 'border-border' },
};

export function CompCard({
  compName,
  tier,
  top4Rate,
  avgPlace,
  carry,
  items,
  units,
  traits,
  onOpenInBuilder,
}: CompCardProps) {
  const tierStyle = TIER_STYLES[tier] ?? TIER_STYLES.B;

  return (
    <div className={`my-2.5 max-w-[540px] rounded-lg border bg-surface overflow-hidden ${tierStyle.border}`}>
      <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-border bg-elevated/45">
        <span className="font-semibold text-sm text-ink truncate">{compName}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenInBuilder && (
            <button
              type="button"
              onClick={() => onOpenInBuilder(compName, units, items)}
              className="inline-flex items-center gap-1 font-mono text-[10.5px] px-2 py-0.5 rounded border border-border bg-canvas text-ink-secondary hover:text-amber-accent hover:border-amber-border active:scale-[0.97] transition-[transform,colors] duration-150 cursor-pointer"
            >
              <LayoutGrid className="w-3 h-3" strokeWidth={1.75} />
              <span className="hidden sm:inline">Open in Builder</span>
              <span className="sm:hidden">Builder</span>
            </button>
          )}
          <span className={`font-mono font-semibold text-xs px-2 py-0.5 rounded border shrink-0 ${tierStyle.badge}`}>
            Tier {tier}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-3.5 py-2 border-b border-border text-xs bg-canvas/35">
        <span className="tabular-nums">
          <span className="text-ink-muted">Top 4 </span>
          <span className="font-mono font-medium text-ink">{top4Rate}%</span>
        </span>
        <span className="tabular-nums">
          <span className="text-ink-muted">Avg </span>
          <span className="font-mono font-medium text-ink">{avgPlace}</span>
        </span>
        {carry && (
          <span>
            <span className="text-ink-muted">Carry </span>
            <span className="font-medium text-amber-accent">{carry}</span>
          </span>
        )}
      </div>

      <div className="px-3.5 py-2.5 space-y-2 text-xs">
        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-ink-muted w-12 shrink-0">Items</span>
            {items.map((item, i) => {
              const tag = getItemTag(item);
              return (
                <span
                  key={i}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${tag.cls}`}
                >
                  <span>{item}</span>
                  {tag.label && (
                    <span className="font-mono text-[10px] opacity-75">{tag.label}</span>
                  )}
                </span>
              );
            })}
          </div>
        )}

        {units.length > 0 && (
          <div className="flex items-start gap-1.5">
            <span className="text-ink-muted w-12 shrink-0 pt-0.5">Core</span>
            <span className="text-ink-secondary leading-relaxed">{units.join(', ')}</span>
          </div>
        )}

        {traits.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-ink-muted w-12 shrink-0">Traits</span>
            {traits.map((t, i) => (
              <span
                key={i}
                className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded border border-border bg-canvas text-ink-secondary"
              >
                {t.name} {t.count}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
