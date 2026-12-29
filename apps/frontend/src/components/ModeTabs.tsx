import { motion } from 'framer-motion';
import type { Mode } from '../api/types';

interface ModeTabsProps {
  value: Mode;
  onChange: (mode: Mode) => void;
}

const MODES: { id: Mode; label: string; description: string }[] = [
  { id: 'normal', label: 'Normal', description: 'General chat without RAG context' },
  { id: 'rag', label: 'RAG', description: 'Grounded Set 17 answers with citations' },
  { id: 'coach', label: 'Coach', description: 'Multi-line strategy and pivot trade-offs' },
];

export function ModeTabs({ value, onChange }: ModeTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Assistant mode"
      className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-canvas p-0.5"
    >
      {MODES.map((mode) => {
        const active = value === mode.id;
        return (
          <button
            key={mode.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(mode.id)}
            title={mode.description}
            className={`relative px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-accent cursor-pointer ${
              active ? 'text-[oklch(0.16_0.015_70)] font-semibold' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {active && (
              <motion.span
                layoutId="active-mode-pill"
                transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                className="absolute inset-0 rounded-md bg-amber-accent"
              />
            )}
            <span className="relative z-10">{mode.label}</span>
          </button>
        );
      })}
    </div>
  );
}
