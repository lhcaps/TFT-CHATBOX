import { useState, useEffect, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import { useFeatureFlag } from '../lib/featureFlags';

interface PatchStatusData {
  current: string | null;
  latest_available: string | null;
  is_stale: boolean;
  ingest_status: string;
}

export function PatchStatus() {
  const demoMode = useFeatureFlag('demo_mode');
  const [status, setStatus] = useState<PatchStatusData | null>(null);
  const [checking, setChecking] = useState(false);

  const fetchStatus = useCallback(async () => {
    if (demoMode) return;
    try {
      const res = await fetch('/api/patch/status');
      if (res.ok) {
        setStatus((await res.json()) as PatchStatusData);
      }
    } catch {
      setStatus(null);
    }
  }, [demoMode]);

  useEffect(() => {
    if (demoMode) {
      setStatus(null);
      return;
    }
    void fetchStatus();
    const interval = setInterval(() => void fetchStatus(), 30 * 60 * 1000);
    return () => clearInterval(interval);
  }, [demoMode, fetchStatus]);

  if (demoMode) {
    return (
      <span
        title="Official CommunityDragon Set 19 data + Patch 19.2b hotfix (Dec 18, 2026). Switch to LOCAL mode for live automated refresh."
        className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums px-2 py-0.5 rounded-md border border-amber-border bg-amber-soft text-amber-accent shrink-0"
      >
        <span>Patch 19.2b</span>
        <span className="hidden md:inline text-ink-secondary">Snapshot</span>
      </span>
    );
  }

  if (!status?.current) {
    return (
      <span className="inline-flex items-center text-xs font-mono px-2 py-0.5 rounded-md border border-border bg-surface text-ink-muted shrink-0">
        Patch offline
      </span>
    );
  }

  const isStale = status.is_stale;

  return (
    <span className="inline-flex items-center gap-1.5 shrink-0">
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-mono tabular-nums px-2 py-0.5 rounded-md border ${
          isStale
            ? 'border-warn/40 bg-warn-soft text-warn'
            : 'border-ok/35 bg-ok-soft text-ok'
        }`}
      >
        <span>Patch {status.current}</span>
        {isStale && status.latest_available && (
          <span className="hidden md:inline text-ink-secondary">
            ({status.latest_available} ready)
          </span>
        )}
      </span>
      <button
        type="button"
        onClick={async () => {
          setChecking(true);
          await fetchStatus();
          setChecking(false);
        }}
        disabled={checking}
        title="Refresh patch status"
        aria-label="Refresh patch status"
        className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-elevated active:scale-[0.95] transition-[transform,color,background-color] duration-150 disabled:opacity-50 cursor-pointer"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} strokeWidth={1.75} />
      </button>
    </span>
  );
}
