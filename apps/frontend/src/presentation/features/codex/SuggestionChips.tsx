import { useState, useEffect } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { getSuggestions } from '../../../infrastructure/api/chat';
import type { Suggestion } from '../../../domain/entities/chat';
import { useFeatureFlag } from '../../../infrastructure/storage/featureFlags';
import { getDemoSuggestions } from '../../../application/demoData';

interface SuggestionChipsProps {
  lastMessage: string;
  lang?: 'en' | 'vi';
  onSelect: (text: string) => void;
}

export function SuggestionChips({ lastMessage, lang = 'en', onSelect }: SuggestionChipsProps) {
  const demoMode = useFeatureFlag('demo_mode');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [dismissedFor, setDismissedFor] = useState<string>('');

  useEffect(() => {
    if (!lastMessage) {
      setSuggestions([]);
      return;
    }

    if (demoMode) {
      setSuggestions(getDemoSuggestions(lastMessage, lang));
      return;
    }

    let cancelled = false;
    void (async () => {
      const result = await getSuggestions(lastMessage, 3);
      if (!cancelled) setSuggestions(result);
    })();
    return () => {
      cancelled = true;
    };
  }, [lastMessage, demoMode, lang]);

  if (!lastMessage || suggestions.length === 0 || dismissedFor === lastMessage) {
    return null;
  }

  return (
    <div className="shrink-0 border-t border-border bg-sidebar/70 px-3 sm:px-6 py-2">
      <div className="flex items-center gap-2 chat-lane">
        <span className="hidden sm:inline text-[11px] font-mono uppercase tracking-wider text-ink-muted shrink-0">
          Next
        </span>
        <div className="flex items-center gap-1.5 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {suggestions.map((s, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onSelect(s.text)}
              className="inline-flex items-center gap-1 text-xs whitespace-nowrap px-2.5 py-1 rounded-md border border-border bg-surface text-ink-secondary hover:bg-elevated hover:text-ink hover:border-border-strong active:scale-[0.97] transition-[transform,background-color,border-color,color] duration-150 shrink-0 cursor-pointer"
            >
              <span>{s.text}</span>
              <ArrowRight className="w-3 h-3 text-amber-accent" strokeWidth={1.75} />
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setDismissedFor(lastMessage)}
          className="p-1 rounded text-ink-muted hover:text-ink hover:bg-elevated shrink-0 cursor-pointer"
          aria-label="Dismiss suggestions"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}
