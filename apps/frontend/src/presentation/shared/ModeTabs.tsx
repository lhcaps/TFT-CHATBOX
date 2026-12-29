import { BookOpen, Compass, LayoutGrid } from 'lucide-react';
import type { UiTab } from '../../domain/entities/tft';

interface ModeTabsProps {
  value: UiTab;
  onChange: (tab: UiTab) => void;
}

const TABS: Array<{ id: UiTab; label: string; Icon: typeof BookOpen }> = [
  { id: 'builder', label: 'Builder', Icon: LayoutGrid },
  { id: 'codex', label: 'Codex', Icon: BookOpen },
  { id: 'coach', label: 'Coach', Icon: Compass },
];

export function ModeTabs({ value, onChange }: ModeTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Workspace mode"
      className="inline-flex items-center rounded-lg border border-border bg-canvas p-0.5 shrink-0"
    >
      {TABS.map(({ id, label, Icon }) => {
        const active = value === id;
        return (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(id)}
            className={`inline-flex items-center gap-1 rounded-md px-2 sm:px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-accent cursor-pointer ${
              active
                ? 'bg-amber-soft text-amber-accent border border-amber-border'
                : 'text-ink-muted border border-transparent hover:text-ink hover:bg-surface'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
