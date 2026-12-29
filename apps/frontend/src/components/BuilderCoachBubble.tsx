import { useEffect, useMemo, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import type { UiLang } from '../api/types';
import {
  answerChallengerQuestion,
  buildLiveBriefing,
  deriveQuickPrompts,
  serializeBoardForLocalCoach,
  type LiveCoachContext,
} from '../builder/challengerCoach';

function renderBold(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4
      ? <strong key={i} className="font-semibold text-ink">{part.slice(2, -2)}</strong>
      : part,
  );
}

interface BuilderCoachBubbleProps {
  context: LiveCoachContext;
  lang: UiLang;
  isDemoMode: boolean;
  boardFingerprint: string;
}

interface CoachMsg {
  role: 'user' | 'coach';
  text: string;
}

export function BuilderCoachBubble({
  context,
  lang,
  isDemoMode,
  boardFingerprint,
}: BuilderCoachBubbleProps) {
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [seenFp, setSeenFp] = useState(boardFingerprint);
  const [messages, setMessages] = useState<CoachMsg[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (boardFingerprint !== seenFp) {
      if (!open) setDirty(true);
      setSeenFp(boardFingerprint);
    }
  }, [boardFingerprint, seenFp, open]);

  const briefing = useMemo(() => buildLiveBriefing(context, lang), [context, lang]);
  const quickPrompts = useMemo(() => deriveQuickPrompts(context, lang), [context, lang]);

  const handleOpen = () => {
    setOpen(true);
    setDirty(false);
  };

  const ask = async (raw: string) => {
    const q = raw.trim();
    if (!q || loading) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: q }]);

    if (isDemoMode) {
      const reply = answerChallengerQuestion(q, context, lang);
      setMessages((prev) => [...prev, { role: 'coach', text: reply }]);
      return;
    }

    setLoading(true);
    try {
      const payload = serializeBoardForLocalCoach(q, context);
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: payload, mode: 'coach', stream: false }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { response?: string; content?: string; message?: string };
      const txt = json.response || json.content || json.message || answerChallengerQuestion(q, context, lang);
      setMessages((prev) => [...prev, { role: 'coach', text: txt }]);
    } catch {
      // Fall back cleanly to deterministic offline Challenger engine if local server is down
      const fallback = answerChallengerQuestion(q, context, lang);
      setMessages((prev) => [...prev, { role: 'coach', text: fallback }]);
    } finally {
      setLoading(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={handleOpen}
        aria-label={lang === 'vi' ? 'Mở Coach Cao Thủ' : 'Open Challenger Coach'}
        className="fixed bottom-4 right-4 z-30 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full border border-amber-border bg-amber-accent text-[oklch(0.16_0.015_70)] font-semibold text-xs active:scale-[0.97] transition-transform duration-150 cursor-pointer"
      >
        <MessageSquare className="w-4 h-4" strokeWidth={1.9} />
        <span>Coach</span>
        {dirty && <span className="w-2 h-2 rounded-full bg-[oklch(0.16_0.015_70)]" />}
      </button>
    );
  }

  return (
    <div
      role="dialog"
      aria-label={lang === 'vi' ? 'Coach Cao Thủ' : 'Challenger Coach'}
      className="fixed bottom-0 right-0 left-0 sm:left-auto sm:bottom-4 sm:right-4 sm:w-[360px] max-h-[72dvh] sm:max-h-[520px] z-40 flex flex-col rounded-t-xl sm:rounded-xl border border-border-strong bg-sidebar overflow-hidden"
    >
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between px-3 py-2 border-b border-border bg-elevated">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-amber-accent" />
          <span className="text-xs font-semibold text-ink">
            {lang === 'vi' ? 'Coach Cao Thủ' : 'Challenger Coach'}
          </span>
          <span className="font-mono text-[10px] text-ink-muted">
            {context.units.length}/{context.level}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close coach"
          className="p-1 rounded text-ink-muted hover:text-ink cursor-pointer"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>

      {/* Scrollable Body: Instant 3-Line Briefing + Q&A */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5 text-xs">
        <div className="rounded-lg border border-amber-border/45 bg-canvas p-2.5 space-y-1.5">
          {briefing.map((line) => (
            <div key={line.label} className="leading-snug">
              <span className="font-mono text-[10px] uppercase tracking-wider text-amber-accent font-semibold mr-1.5">
                {line.label}:
              </span>
              <span className="text-ink-secondary">{line.text}</span>
            </div>
          ))}
        </div>

        {/* 3 Board-Derived Quick Prompts */}
        <div className="flex flex-wrap gap-1.5">
          {quickPrompts.map((qp) => (
            <button
              key={qp}
              type="button"
              onClick={() => void ask(qp)}
              className="text-left text-[10.5px] px-2 py-1 rounded border border-border bg-surface text-ink-secondary hover:text-amber-accent hover:border-amber-border transition-colors duration-150 cursor-pointer"
            >
              {qp}
            </button>
          ))}
        </div>

        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`rounded-lg px-2.5 py-2 leading-snug whitespace-pre-wrap ${
              m.role === 'user'
                ? 'ml-6 bg-amber-soft border border-amber-border/50 text-ink'
                : 'mr-2 bg-surface border border-border text-ink-secondary'
            }`}
          >
            {renderBold(m.text)}
          </div>
        ))}
        {loading && <div className="text-[11px] font-mono text-ink-muted">Analyzing...</div>}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(input);
        }}
        className="shrink-0 flex items-center gap-1.5 p-2 border-t border-border bg-surface"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={lang === 'vi' ? 'Hỏi ghép đồ, xoay bài, xếp bàn...' : 'Ask slam, pivot, positioning...'}
          className="flex-1 h-8 px-2.5 rounded border border-border bg-canvas text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-amber-border"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          aria-label="Send question"
          className="h-8 px-2.5 rounded bg-amber-accent text-[oklch(0.16_0.015_70)] disabled:opacity-40 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </form>
    </div>
  );
}
