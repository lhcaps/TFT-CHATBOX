import type { LineOfPlay, PivotLine } from '../../../domain/entities/chat';

interface CoachLineOfPlayProps {
  lines: LineOfPlay[];
  pivots?: PivotLine[];
  onInspectEntity?: (query: string) => void;
}

export function CoachLineOfPlay({ lines, pivots = [], onInspectEntity }: CoachLineOfPlayProps) {
  if (lines.length === 0 && pivots.length === 0) return null;

  return (
    <div className="my-2.5 max-w-[520px] space-y-2.5">
      {lines.map((line, i) => (
        <div
          key={i}
          className={`rounded-lg border overflow-hidden bg-surface ${
            i === 0 ? 'border-amber-border' : 'border-border'
          }`}
        >
          <div className="flex items-center gap-2 px-3.5 py-2 border-b border-border bg-elevated/45">
            <span
              className={`font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border ${
                i === 0
                  ? 'border-amber-border bg-amber-soft text-amber-accent'
                  : 'border-border bg-canvas text-ink-secondary'
              }`}
            >
              {i === 0 ? 'Primary' : `Option ${i + 1}`}
            </span>
            <span className="font-semibold text-sm text-ink truncate">{line.name}</span>
          </div>

          <div className="divide-y divide-border text-xs">
            {line.econ && (
              <div className="flex gap-3 px-3.5 py-2">
                <span className="text-ink-muted w-14 shrink-0">Econ</span>
                <span className="text-ink-secondary leading-relaxed">{line.econ}</span>
              </div>
            )}
            {line.items && line.items.length > 0 && (
              <div className="flex gap-3 px-3.5 py-2 items-center">
                <span className="text-ink-muted w-14 shrink-0">Items</span>
                <div className="flex flex-wrap gap-1.5">
                  {line.items.map((item, j) => (
                    <button
                      key={j}
                      type="button"
                      onClick={() => onInspectEntity?.(item)}
                      className="px-2 py-0.5 rounded border border-border bg-canvas text-ink hover:text-amber-accent hover:border-amber-border transition-colors duration-150 cursor-pointer"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {line.timing && (
              <div className="flex gap-3 px-3.5 py-2">
                <span className="text-ink-muted w-14 shrink-0">Timing</span>
                <span className="text-ink-secondary leading-relaxed">{line.timing}</span>
              </div>
            )}
            {line.risk && (
              <div className="flex gap-3 px-3.5 py-2 bg-warn-soft/50">
                <span className="text-warn font-medium w-14 shrink-0">Risk</span>
                <span className="text-ink-secondary leading-relaxed">{line.risk}</span>
              </div>
            )}
          </div>
        </div>
      ))}

      {pivots.length > 0 && (
        <div className="rounded-lg border border-border bg-surface overflow-hidden">
          <div className="px-3.5 py-2 border-b border-border bg-elevated/35">
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-secondary">
              Pivot Fallback
            </span>
          </div>
          <div className="divide-y divide-border">
            {pivots.map((pivot, i) => (
              <div key={i} className="px-3.5 py-2.5 text-xs leading-relaxed">
                <span className="font-semibold text-ink">{pivot.name}: </span>
                <span className="text-ink-secondary">{pivot.timing}</span>
                {pivot.transferable && (
                  <div className="mt-1 text-ink-muted">Transfer: {pivot.transferable}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
