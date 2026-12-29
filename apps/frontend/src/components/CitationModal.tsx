import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Copy, X } from 'lucide-react';
import { toast } from 'sonner';

interface CitationModalProps {
  citation: {
    id: string;
    source: string;
    heading: string;
    text: string;
    score: number;
  } | null;
  onClose: () => void;
}

export function CitationModal({ citation, onClose }: CitationModalProps) {
  useEffect(() => {
    if (!citation) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [citation, onClose]);

  const percent = citation ? Math.round(citation.score * 100) : 0;

  return (
    <AnimatePresence>
      {citation && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Citation source details"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/80 backdrop-blur-[3px] p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 4 }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            className="bg-surface border border-border-strong rounded-xl p-5 max-w-xl w-full max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-3 mb-3 border-b border-border">
              <div className="flex-1 min-w-0">
                <span className="text-xs font-mono text-amber-accent block truncate" title={citation.source}>
                  {citation.source}
                </span>
                {citation.heading && (
                  <span className="text-xs text-ink-muted block truncate mt-0.5" title={citation.heading}>
                    {citation.heading}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-mono tabular-nums text-ink-secondary px-2 py-0.5 rounded border border-border bg-canvas">
                  {percent}% match
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        `${citation.source}\n${citation.heading}\n${citation.text}`,
                      );
                      toast.success('Citation copied');
                    } catch {
                      toast.error('Clipboard unavailable');
                    }
                  }}
                  className="p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-elevated active:scale-[0.95] transition-[transform,color,background-color] duration-150 cursor-pointer"
                  aria-label="Copy citation"
                  title="Copy citation"
                >
                  <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-elevated active:scale-[0.95] transition-[transform,color,background-color] duration-150 cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            <div className="text-sm text-ink-secondary whitespace-pre-wrap leading-relaxed">
              {citation.text}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
