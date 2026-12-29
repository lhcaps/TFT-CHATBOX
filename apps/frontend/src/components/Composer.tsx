import { useState, useRef, useCallback, useEffect } from 'react';
import { Send, Square } from 'lucide-react';
import { Button } from '~/components/ui/button';
import { Textarea } from '~/components/ui/textarea';

interface ComposerProps {
  onSend: (message: string) => void;
  onAbort?: () => void;
  isStreaming?: boolean;
  disabled?: boolean;
  placeholder?: string;
  coachMode?: boolean;
  activePreset?: string | null;
  onPresetChange?: (preset: string | null) => void;
}

const SCENARIO_PRESETS = [
  { tag: '[fast8]', label: 'Fast 8' },
  { tag: '[hyperoll]', label: 'Hyperoll' },
  { tag: '[1star]', label: '1-Star Opener' },
  { tag: '[lategame]', label: 'Late Game' },
];

export function Composer({
  onSend,
  onAbort,
  isStreaming = false,
  disabled,
  placeholder = 'Ask Set 19 stats, unlocks, or pivots...',
  coachMode = false,
  activePreset = null,
  onPresetChange,
}: ComposerProps) {
  const [input, setInput] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [input]);

  const submit = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed || disabled) return;
    const message = activePreset ? `${activePreset} ${trimmed}` : trimmed;
    onSend(message);
    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    textareaRef.current?.focus();
  }, [input, disabled, onSend, activePreset]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submit();
      }
    },
    [submit],
  );

  return (
    <div className="shrink-0 border-t border-border bg-sidebar px-3 sm:px-6 py-3">
      <div className="max-w-3xl mx-auto">
        {coachMode && (
          <div className="flex flex-wrap items-center gap-1.5 mb-2.5">
            <span className="text-[11px] font-mono uppercase tracking-wider text-ink-muted mr-1">
              Scenario
            </span>
            {SCENARIO_PRESETS.map((preset) => {
              const isActive = activePreset === preset.tag;
              return (
                <button
                  key={preset.tag}
                  type="button"
                  onClick={() => onPresetChange?.(isActive ? null : preset.tag)}
                  aria-pressed={isActive}
                  className={`text-xs px-2.5 py-1 rounded-md border transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-accent cursor-pointer ${
                    isActive
                      ? 'bg-amber-soft text-amber-accent border-amber-border font-medium'
                      : 'bg-surface text-ink-secondary border-border hover:bg-elevated hover:text-ink'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex gap-2.5 items-end">
          <Textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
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
              onClick={submit}
              disabled={disabled || !input.trim()}
              className="h-[44px] px-4 shrink-0"
            >
              <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Send</span>
            </Button>
          )}
        </div>

        <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-muted">
          <span>Enter to send, Shift+Enter for new line</span>
          {activePreset && (
            <span className="font-mono text-amber-accent">prefix: {activePreset}</span>
          )}
        </div>
      </div>
    </div>
  );
}
