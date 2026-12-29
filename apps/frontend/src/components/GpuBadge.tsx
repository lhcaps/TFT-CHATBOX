import { Cpu } from 'lucide-react';
import { useGpuStatus, type GpuStatus } from '../hooks/useGpuStatus';
import { useFeatureFlag } from '../lib/featureFlags';

interface GpuBadgeProps {
  status: GpuStatus;
  demoMode?: boolean;
}

export function GpuBadge({ status, demoMode = false }: GpuBadgeProps) {
  if (demoMode) {
    return (
      <span
        title="Running in browser sandbox mode with verified Set 17 snapshot fixtures"
        className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono text-ink-muted px-2 py-0.5 rounded-md border border-border bg-surface"
      >
        <Cpu className="w-3 h-3 text-amber-accent" strokeWidth={1.75} />
        <span>No GPU required</span>
      </span>
    );
  }

  if (!status.gpu_available) {
    return (
      <span
        title="Local GPU / Ollama status unavailable"
        className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono text-ink-muted"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-ink-muted shrink-0" />
        <span>GPU N/A</span>
      </span>
    );
  }

  const used = status.vram_used_mb ?? 0;
  const total = status.vram_total_mb ?? 1;
  const pct = status.percent_used ?? 0;
  const dotClass = pct > 80 ? 'bg-danger' : pct > 60 ? 'bg-warn' : 'bg-ok';

  return (
    <span
      title={`${used} / ${total} MB VRAM | ${status.models_loaded.join(', ') || 'idle'}`}
      className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-ink-secondary px-2 py-0.5 rounded-md border border-border bg-surface"
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
      <span>
        {used}/{total} MB
      </span>
    </span>
  );
}

export function GpuStatusBadge() {
  const demoMode = useFeatureFlag('demo_mode');
  const status = useGpuStatus(!demoMode);
  return <GpuBadge status={status} demoMode={demoMode} />;
}
