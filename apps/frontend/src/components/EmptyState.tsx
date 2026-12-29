import { ArrowUpRight, BookOpen, Compass, MessageSquare } from 'lucide-react';
import type { Mode } from '../api/types';
import { STARTER_PROMPTS } from '../demo/demoData';

interface EmptyStateProps {
  mode?: Mode;
  onSelectPrompt?: (prompt: string) => void;
}

const MODE_META: Record<Mode, { label: string; summary: string; Icon: typeof BookOpen }> = {
  rag: {
    label: 'RAG Knowledge Mode',
    summary: 'Retrieves exact Set 19 stats, 32 Champion Unlocks, and Patch 19.2b deltas with clickable source citations.',
    Icon: BookOpen,
  },
  coach: {
    label: 'Coach Decision Mode',
    summary: 'Frames primary lines, pivot fallbacks, and risk trade-offs without dictating a single move.',
    Icon: Compass,
  },
  normal: {
    label: 'Normal Chat Mode',
    summary: 'Direct assistant conversation for general TFT questions and system walkthroughs.',
    Icon: MessageSquare,
  },
};

export function EmptyState({ mode = 'rag', onSelectPrompt }: EmptyStateProps) {
  const meta = MODE_META[mode];
  const Icon = meta.Icon;
  const prompts = STARTER_PROMPTS[mode];

  return (
    <div className="max-w-2xl mx-auto py-8 sm:py-14 px-2 sm:px-4">
      <div className="flex items-center gap-2 text-xs font-mono text-amber-accent uppercase tracking-wider mb-3">
        <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
        <span>{meta.label}</span>
      </div>

      <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink mb-2">
        Ask Hexline anything about Set 19.
      </h2>
      <p className="text-sm text-ink-secondary leading-relaxed max-w-[60ch] mb-6">
        {meta.summary}
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {prompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => onSelectPrompt?.(prompt)}
            className="group flex items-start justify-between gap-3 text-left rounded-lg border border-border bg-surface px-3.5 py-3 hover:bg-elevated hover:border-border-strong active:scale-[0.98] transition-[transform,background-color,border-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-accent cursor-pointer"
          >
            <span className="text-sm text-ink leading-snug">{prompt}</span>
            <ArrowUpRight
              className="w-4 h-4 shrink-0 text-ink-muted group-hover:text-amber-accent mt-0.5 transition-colors duration-150"
              strokeWidth={1.75}
            />
          </button>
        ))}
      </div>

      <div className="mt-6 pt-4 border-t border-border flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-ink-muted">
        <span>Data: Set 19 · Prismatic Tour · Patch 19.2b (94 units, 32 unlocks)</span>
        <span>Unofficial companion: no overlay, no opponent scouting</span>
      </div>
    </div>
  );
}
