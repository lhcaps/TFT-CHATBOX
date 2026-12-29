import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, MessageSquare, Send, X } from 'lucide-react';
import type { UiLang } from '../api/types';
import type { HexUnit } from '../builder/boardRules';
import {
  answerChallengerQuestion,
  buildLiveBriefing,
  deriveQuickPrompts,
  serializeBoardForLocalCoach,
  type LiveCoachContext,
} from '../builder/challengerCoach';
import { ENEMY_THREAT_CHIPS, type CounterPlan } from '../builder/positioningEngine';

function renderBold(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4
      ? <strong key={i} className="font-semibold text-ink">{part.slice(2, -2)}</strong>
      : part,
  );
}

async function downscaleImageToJpegBase64(file: File, maxDim = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Read failed'));
    reader.readAsDataURL(file);
  });
}

interface BuilderCoachBubbleProps {
  context: LiveCoachContext;
  lang: UiLang;
  isDemoMode: boolean;
  boardFingerprint: string;
  onApplyLayout: (nextUnits: HexUnit[]) => void;
}

interface CoachMsg {
  role: 'user' | 'coach';
  text: string;
  counterPlan?: CounterPlan;
}

export function BuilderCoachBubble({
  context,
  lang,
  isDemoMode,
  boardFingerprint,
  onApplyLayout,
}: BuilderCoachBubbleProps) {
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [seenFp, setSeenFp] = useState(boardFingerprint);
  const [messages, setMessages] = useState<CoachMsg[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoImageNotice, setDemoImageNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (boardFingerprint !== seenFp) {
      if (!open) setDirty(true);
      setSeenFp(boardFingerprint);
    }
  }, [boardFingerprint, seenFp, open]);

  const briefing = useMemo(() => buildLiveBriefing(context, lang), [context, lang]);
  const quickPrompts = useMemo(() => deriveQuickPrompts(context, lang), [context, lang]);

  const ask = async (raw: string, imageBase64?: string) => {
    const q = raw.trim();
    if (!q || loading) return;
    setInput('');
    setDemoImageNotice(null);
    setMessages((prev) => [...prev, { role: 'user', text: q }]);

    if (isDemoMode) {
      const reply = answerChallengerQuestion(q, context, lang);
      setMessages((prev) => [...prev, { role: 'coach', text: reply.text, counterPlan: reply.counterPlan }]);
      return;
    }

    setLoading(true);
    try {
      const payload = serializeBoardForLocalCoach(q, context);
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: 'builder-local-coach',
          message: payload,
          mode: 'coach',
          stream: false,
          ...(imageBase64 ? { image_base64: imageBase64 } : {}),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { text?: string; response?: string; content?: string };
      const txt = json.text || json.response || json.content || answerChallengerQuestion(q, context, lang).text;
      setMessages((prev) => [...prev, { role: 'coach', text: txt }]);
    } catch {
      const fallback = answerChallengerQuestion(q, context, lang);
      setMessages((prev) => [...prev, { role: 'coach', text: fallback.text, counterPlan: fallback.counterPlan }]);
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await downscaleImageToJpegBase64(file, 1024);
      if (isDemoMode) {
        setDemoImageNotice(file.name);
        return;
      }
      await ask(
        lang === 'vi'
          ? `Phân tích ảnh VOD/sau trận (${file.name}) và gợi ý xếp bài khắc chế.`
          : `Review post-game/VOD screenshot (${file.name}) and suggest counter positioning.`,
        dataUrl,
      );
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'coach',
          text: lang === 'vi' ? 'Không đọc được ảnh. Hãy chọn file PNG/JPG hợp lệ.' : 'Failed to process image file.',
        },
      ]);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setDirty(false);
        }}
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
      className="fixed inset-x-2 bottom-2 max-h-[82dvh] sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-[clamp(320px,26vw,440px)] sm:h-[min(640px,calc(100dvh-88px))] z-40 flex flex-col rounded-xl border border-border-strong bg-sidebar overflow-hidden"
    >
      <div className="shrink-0 flex items-center justify-between px-3 py-2 border-b border-border bg-elevated">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-amber-accent" />
          <span className="text-xs font-semibold text-ink">
            {lang === 'vi' ? 'Coach Cao Thủ' : 'Challenger Coach'}
          </span>
          <span className="font-mono text-[10px] text-ink-muted tabular-nums">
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

        {/* Enemy Counter Chips */}
        <div className="space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-ink-muted">
            {lang === 'vi' ? 'Khắc chế địch' : 'Counter enemy'}
          </div>
          <div className="flex flex-wrap gap-1">
            {ENEMY_THREAT_CHIPS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() =>
                  void ask(
                    lang === 'vi'
                      ? `Khắc chế ${chip.vi} (${chip.id})`
                      : `Counter ${chip.en} (${chip.id})`,
                  )
                }
                className="font-mono text-[10px] px-2 py-0.5 rounded border border-border bg-surface text-ink-secondary hover:text-amber-accent hover:border-amber-border cursor-pointer"
              >
                {lang === 'vi' ? chip.vi : chip.en}
              </button>
            ))}
          </div>
        </div>

        {/* Honest DEMO VOD Screenshot Notice */}
        {demoImageNotice && (
          <div className="rounded-lg border border-warn/40 bg-warn-soft/35 p-2.5 text-[11px] space-y-1.5">
            <div className="font-semibold text-warn">
              {lang === 'vi'
                ? `Phân tích ảnh (${demoImageNotice}) cần LOCAL Vision`
                : `Screenshot review (${demoImageNotice}) requires LOCAL Vision`}
            </div>
            <p className="text-ink-secondary leading-snug">
              {lang === 'vi'
                ? 'Chế độ DEMO không giả lập đọc ảnh. Hãy chạy LOCAL với Ollama Vision (qwen2.5vl / gemma3) hoặc bấm nhanh các chip Khắc chế địch phía trên để tự xếp bàn offline.'
                : 'DEMO mode never fakes image recognition. Switch to LOCAL with Ollama Vision (qwen2.5vl / gemma3), or use the Counter Enemy chips above offline.'}
            </p>
          </div>
        )}

        {/* 3 Dynamic Quick Prompts */}
        <div className="flex flex-wrap gap-1.5">
          {quickPrompts.map((qp) => (
            <button
              key={qp}
              type="button"
              onClick={() => void ask(qp)}
              className="text-left text-[10.5px] px-2 py-1 rounded border border-border bg-surface text-ink-secondary hover:text-amber-accent hover:border-amber-border cursor-pointer"
            >
              {qp}
            </button>
          ))}
        </div>

        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`rounded-lg px-2.5 py-2 leading-snug whitespace-pre-wrap space-y-1.5 ${
              m.role === 'user'
                ? 'ml-6 bg-amber-soft border border-amber-border/50 text-ink'
                : 'mr-2 bg-surface border border-border text-ink-secondary'
            }`}
          >
            <div>{renderBold(m.text)}</div>
            {m.counterPlan && context.units.length > 0 && (
              <button
                type="button"
                onClick={() => onApplyLayout(m.counterPlan!.nextUnits)}
                className="inline-flex items-center gap-1 font-mono text-[10.5px] px-2 py-1 rounded border border-amber-border bg-amber-soft text-amber-accent hover:bg-elevated cursor-pointer"
              >
                {lang === 'vi' ? 'Áp dụng xếp bài' : 'Apply Positioning'}
              </button>
            )}
          </div>
        ))}
        {loading && <div className="text-[11px] font-mono text-ink-muted">Analyzing...</div>}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(input);
        }}
        className="shrink-0 flex items-center gap-1.5 p-2 border-t border-border bg-surface"
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => void handleFileChange(e)}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          title={lang === 'vi' ? 'Tải ảnh VOD / sau trận (thủ công)' : 'Upload post-game/VOD screenshot (manual)'}
          aria-label="Upload VOD screenshot"
          className="h-8 px-2 rounded border border-border bg-canvas text-ink-secondary hover:text-amber-accent cursor-pointer"
        >
          <ImagePlus className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={lang === 'vi' ? 'Hỏi ghép đồ, xoay bài, khắc chế...' : 'Ask slam, pivot, counter...'}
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
