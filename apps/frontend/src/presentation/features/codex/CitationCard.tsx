import type { Citation } from '../../../domain/entities/chat';

interface CitationCardProps {
  citation: Citation;
  onClick?: () => void;
  isLoading?: boolean;
  textPreview?: string;
}

export function CitationCard({ citation, onClick, isLoading, textPreview }: CitationCardProps) {
  const percent = Math.round(citation.score * 100);

  if (isLoading) {
    return (
      <div className="rounded-md border border-border bg-canvas/70 p-2.5">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="h-3 bg-elevated rounded w-32 animate-pulse" />
          <div className="h-3 bg-elevated rounded w-10 animate-pulse" />
        </div>
        <div className="h-3 bg-elevated/80 rounded w-full mb-1.5 animate-pulse" />
        <div className="h-3 bg-elevated/60 rounded w-2/3 animate-pulse" />
      </div>
    );
  }

  if (textPreview) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full text-left rounded-md border border-border bg-canvas/70 p-2.5 hover:border-border-strong transition-colors duration-150 cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="text-[11px] font-mono text-amber-accent truncate" title={citation.source}>
            {citation.source}
          </span>
          <span className="text-[10px] font-mono text-ink-muted shrink-0">preview</span>
        </div>
        <p className="text-xs text-ink-secondary line-clamp-2">{textPreview}</p>
      </button>
    );
  }

  const truncatedText =
    citation.text.length > 180 ? citation.text.slice(0, 180).trimEnd() + '...' : citation.text;

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left rounded-md border border-border bg-canvas/70 p-2.5 hover:border-border-strong hover:bg-canvas active:scale-[0.99] transition-[transform,background-color,border-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-accent cursor-pointer"
    >
      <div className="flex items-center justify-between gap-2 mb-0.5">
        <span className="text-[11px] font-mono text-ink-secondary truncate" title={citation.source}>
          {citation.source}
        </span>
        <span className="text-[11px] font-mono tabular-nums text-amber-accent shrink-0">
          {percent}%
        </span>
      </div>
      {citation.heading && (
        <div className="text-[11px] text-ink-muted truncate mb-1" title={citation.heading}>
          {citation.heading}
        </div>
      )}
      <p className="text-xs text-ink-secondary leading-relaxed">{truncatedText}</p>
    </button>
  );
}
