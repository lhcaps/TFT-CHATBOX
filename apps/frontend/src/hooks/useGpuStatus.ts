import { useState, useEffect, useCallback } from 'react';

export interface GpuStatus {
  gpu_available: boolean;
  vram_used_mb: number | null;
  vram_total_mb: number | null;
  percent_used: number | null;
  models_loaded: string[];
}

const EMPTY_GPU: GpuStatus = {
  gpu_available: false,
  vram_used_mb: null,
  vram_total_mb: null,
  percent_used: null,
  models_loaded: [],
};

const GPU_ENDPOINT = '/api/health/gpu';
const POLL_INTERVAL_MS = 30_000;

async function fetchGpuStatus(): Promise<GpuStatus> {
  const res = await fetch(GPU_ENDPOINT);
  if (!res.ok) return EMPTY_GPU;
  return res.json() as Promise<GpuStatus>;
}

export function useGpuStatus(enabled = true) {
  const [status, setStatus] = useState<GpuStatus>(EMPTY_GPU);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const data = await fetchGpuStatus();
      setStatus(data);
    } catch {
      setStatus(EMPTY_GPU);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setStatus(EMPTY_GPU);
      return;
    }
    void refresh();
    const interval = setInterval(() => {
      void refresh();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [enabled, refresh]);

  return status;
}
