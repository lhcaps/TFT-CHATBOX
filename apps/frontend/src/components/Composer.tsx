import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { Send, Square } from 'lucide-react';
import { Button } from '~/components/ui/button';
import { Textarea } from '~/components/ui/textarea';
import type { UiLang } from '../api/types';
import type { Set19FullData } from '../demo/set19FullLoader';
import { normalizeQuery } from '../demo/demoEngine';
import { GameIcon } from './GameIcon';

interface ComposerProps {
  onSend: (message: string) => void;
  onAbort?: () => void;
  isStreaming?: boolean;
  disabled?: boolean;
  placeholder?: string;
  data?: Set19FullData | null;
  lang?: UiLang;
  enableAutocomplete?: boolean;
  showDirectLlmToggle?: boolean;
  directLlm?: boolean;
  onToggleDirectLlm?: () => void;
}

interface AutocompleteItem {
  id: string;
  kind: 'unit' | 'trait' | 'item' | 'augment';
  title: string;
  sub: string;
  icon: string;
  query: string;
}

export function Composer({
  onSend,
  onAbort,
  isStreaming = false,
  disabled,
  placeholder = 'Ask Set 19 stats, unlocks, or pivots...',
  data = null,
  lang = 'en',
  enableAutocomplete = false,
  showDirectLlmToggle = false,
  directLlm = false,
  onToggleDirectLlm,
}: ComposerProps) {
  const [input, setInput] = useState('');
  const [acIndex, setAcIndex] = useState(0);
  const [acOpen, setAcOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [input]);

  const suggestions = useMemo<AutocompleteItem[]>(() => {
    if (!enableAutocomplete || !data) return [];
    const q = normalizeQuery(input);
    if (q.length < 2 || q.length > 36) return [];

    const out: Array<AutocompleteItem & { score: number }> = [];
    const push = (item: AutocompleteItem, en: string, vi: string, base: number) => {
      const ne = normalizeQuery(en);
      const nv = normalizeQuery(vi);
      let score = 0;
      if (ne.startsWith(q) || nv.startsWith(q)) score = base + 20;
      else if (ne.includes(q) || nv.includes(q)) score = base;
      if (score > 0) out.push({ ...item, score });
    };

    for (const c of data.champions) {
      const name = lang === 'vi' ? c.viName : c.displayName;
      push(
        {
          id: `u-${c.id}`,
          kind: 'unit',
          title: name,
          sub: `${c.cost}c · ${c.traits[0] ?? ''}`,
          icon: c.icon,
          query: lang === 'vi' ? `${name} build đồ gì?` : `${c.displayName} stats and build`,
        },
        c.displayName,
        c.viName,
        40,
      );
    }
    for (const t of data.traits) {
      const name = lang === 'vi' ? t.viName : t.name;
      push(
        {
          id: `t-${t.id}`,
          kind: 'trait',
          title: name,
          sub: `${t.category.replace('_', ' ')} · ${t.breakpoints.join('/') || '-'}`,
          icon: t.icon,
          query: name,
        },
        t.name,
        t.viName,
        32,
      );
    }
    for (const it of data.items) {
      const name = lang === 'vi' ? it.viName : it.name;
      push(
        {
          id: `i-${it.id}`,
          kind: 'item',
          title: name,
          sub: `${it.tier} · ${it.category}`,
          icon: it.icon,
          query: it.tier === 'component'
            ? (lang === 'vi' ? `${it.viName} ghép được những đồ gì?` : `What does ${it.name} build into?`)
            : name,
        },
        it.name,
        it.viName,
        28,
      );
    }
    for (const a of data.augments) {
      const name = lang === 'vi' ? a.viName : a.name;
      push(
        {
          id: `a-${a.id}`,
          kind: 'augment',
          title: name,
          sub: `${a.tier}${a.isPrismaticTour ? ' · Tour' : a.isHero ? ' · Hero' : ''}`,
          icon: a.icon,
          query: lang === 'vi' ? `lõi ${name}` : `${a.name} augment`,
        },
        a.name,
        a.viName,
        20,
      );
    }

    out.sort((a, b) => b.score - a.score || a.title.length - b.title.length);
    return out.slice(0, 6);
  }, [enableAutocomplete, data, input, lang]);

  useEffect(() => {
    setAcIndex(0);
    setAcOpen(suggestions.length > 0);
  }, [suggestions.length, input]);

  const submit = useCallback(
    (overrideText?: string) => {
      const trimmed = (overrideText ?? input).trim();
      if (!trimmed || disabled) return;
      onSend(trimmed);
      setInput('');
      setAcOpen(false);
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      textareaRef.current?.focus();
    },
    [input, disabled, onSend],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (acOpen && suggestions.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setAcIndex((i) => (i + 1) % suggestions.length);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setAcIndex((i) => (i - 1 + suggestions.length) % suggestions.length);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          setAcOpen(false);
          return;
        }
        if (e.key === 'Enter' && !e.shiftKey) {
          // Only pick from autocomplete when query is a short entity prefix
          if (input.trim().split(/\s+/).length <= 3) {
            e.preventDefault();
            submit(suggestions[acIndex].query);
            return;
          }
        }
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submit();
      }
    },
    [acOpen, suggestions, acIndex, input, submit],
  );

  return (
    <div className="shrink-0 border-t border-border bg-sidebar px-3 sm:px-6 py-3">
      <div className="max-w-3xl mx-auto relative">
        {/* Composer Autocomplete Dropdown */}
        {acOpen && suggestions.length > 0 && (
          <div
            role="listbox"
            aria-label="Entity suggestions"
            className="absolute bottom-full left-0 right-0 mb-2 z-30 rounded-lg border border-border-strong bg-elevated shadow-xl overflow-hidden"
          >
            {suggestions.map((s, idx) => (
              <button
                key={s.id}
                role="option"
                aria-selected={idx === acIndex}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  submit(s.query);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors duration-100 cursor-pointer ${
                  idx === acIndex ? 'bg-amber-soft text-ink' : 'hover:bg-surface text-ink-secondary'
                }`}
              >
                <GameIcon src={s.icon} alt={s.title} size="xs" tierRing="border-border" />
                <span className="font-medium text-ink truncate flex-1">{s.title}</span>
                <span className="font-mono text-[10px] text-ink-muted truncate max-w-[140px]">{s.sub}</span>
                <span className="font-mono text-[9.5px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-border bg-canvas text-amber-accent shrink-0">
                  {s.kind}
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="flex gap-2.5 items-end">
          <Textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={() => setTimeout(() => setAcOpen(false), 120)}
            placeholder={placeholder}
            disabled={disabled}
            rows={1}
          />
          {isStreaming ? (
            <Button
              type="button"
              variant="destructive"
              onClick={onAbort}
              className="h-[44px] px-4 shrink-0"
            >
              <Square className="w-3.5 h-3.5 fill-current" strokeWidth={1.75} />
              <span>Stop</span>
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() => submit()}
              disabled={disabled || !input.trim()}
              className="h-[44px] px-4 shrink-0"
            >
              <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">{lang === 'vi' ? 'Gửi' : 'Send'}</span>
            </Button>
          )}
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-ink-muted">
          <span>
            {lang === 'vi'
              ? 'Enter để gửi, Shift+Enter xuống dòng'
              : 'Enter to send, Shift+Enter for new line'}
          </span>

          {showDirectLlmToggle && onToggleDirectLlm && (
            <button
              type="button"
              onClick={onToggleDirectLlm}
              aria-pressed={directLlm}
              className={`font-mono text-[10.5px] px-2 py-0.5 rounded border transition-colors duration-150 cursor-pointer ${
                directLlm
                  ? 'border-amber-border bg-amber-soft text-amber-accent'
                  : 'border-border bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              Direct LLM: {directLlm ? 'ON' : 'OFF'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
