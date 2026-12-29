import { ArrowUpRight, BookOpen, Compass, MessageSquare } from 'lucide-react';
import type { Mode, UiLang } from '../../domain/entities/tft';
import { STARTER_PROMPTS_BY_LANG } from '../../application/demoData';

interface EmptyStateProps {
  mode?: Mode;
  lang?: UiLang;
  onSelectPrompt?: (prompt: string) => void;
}

const MODE_META: Record<UiLang, Record<Mode, { label: string; summary: string; Icon: typeof BookOpen }>> = {
  en: {
    rag: {
      label: 'Codex · Graph + RRF',
      summary: 'Search all 94 Set 19 units, 50 traits, 158 items, 391 augments, 32 unlocks, and Patch 19.2b deltas with clickable citations.',
      Icon: BookOpen,
    },
    coach: {
      label: 'Coach Decision Engine',
      summary: 'Pick Stage, Tempo, Plan, and Components below (or import your board from Builder) to score primary lines and pivots.',
      Icon: Compass,
    },
    normal: {
      label: 'Direct LLM Chat',
      summary: 'Direct local assistant conversation for general TFT questions and system walkthroughs.',
      Icon: MessageSquare,
    },
  },
  vi: {
    rag: {
      label: 'Codex · Graph + RRF',
      summary: 'Tra cứu đầy đủ 94 tướng, 50 tộc/hệ, 158 trang bị, 391 lõi công nghệ, 32 nhiệm vụ mở khóa và Patch 19.2b kèm trích dẫn.',
      Icon: BookOpen,
    },
    coach: {
      label: 'Coach Phân Tích Spot',
      summary: 'Chọn Vòng, Nhịp, Lối chơi và Mảnh đồ bên dưới (hoặc nhập từ Builder) để chấm điểm hướng đánh và bài xoay.',
      Icon: Compass,
    },
    normal: {
      label: 'Direct LLM Chat',
      summary: 'Trò chuyện trực tiếp với mô hình cục bộ Ollama về chiến thuật TFT hoặc kiến trúc hệ thống.',
      Icon: MessageSquare,
    },
  },
};

export function EmptyState({ mode = 'rag', lang = 'en', onSelectPrompt }: EmptyStateProps) {
  const meta = MODE_META[lang][mode];
  const Icon = meta.Icon;
  const prompts = STARTER_PROMPTS_BY_LANG[lang][mode];

  return (
    <div className="max-w-2xl mx-auto py-8 sm:py-12 px-2 sm:px-4">
      <div className="flex items-center gap-2 text-xs font-mono text-amber-accent uppercase tracking-wider mb-3">
        <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
        <span>{meta.label}</span>
      </div>

      <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink mb-2">
        {lang === 'vi'
          ? 'Hỏi Hexline mọi thứ về Mùa 19.'
          : 'Ask Hexline anything about Set 19.'}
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
        <span>Set 19 · Prismatic Tour · Patch 19.2b (94 units, 50 traits, 158 items, 391 augments)</span>
        <span>{lang === 'vi' ? 'Không overlay, không soi đối thủ' : 'Unofficial companion: no overlay, no scouting'}</span>
      </div>
    </div>
  );
}
