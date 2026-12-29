import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type AppMode = 'demo' | 'local';

export interface FeatureFlags {
  demo_mode: boolean;
  local_full_stack: boolean;
  show_gpu_telemetry: boolean;
  show_patch_status: boolean;
}

interface FeatureFlagContextValue {
  mode: AppMode;
  flags: FeatureFlags;
  setMode: (mode: AppMode) => void;
  toggleMode: () => void;
}

const STORAGE_KEY = 'tft_copilot_mode';

function resolveInitialMode(): AppMode {
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('mode');
    if (param === 'demo' || param === 'local') return param;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'demo' || saved === 'local') return saved;
  }
  const envDefault = import.meta.env.VITE_DEFAULT_MODE;
  if (envDefault === 'local' || envDefault === 'demo') return envDefault;
  return 'demo';
}

const FeatureFlagContext = createContext<FeatureFlagContextValue | null>(null);

export function FeatureFlagProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<AppMode>(resolveInitialMode);

  const setMode = useCallback((next: AppMode) => {
    setModeState(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, next);
      const url = new URL(window.location.href);
      url.searchParams.set('mode', next);
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const toggleMode = useCallback(() => {
    setMode(mode === 'demo' ? 'local' : 'demo');
  }, [mode, setMode]);

  useEffect(() => {
    const syncFromUrl = () => {
      const param = new URLSearchParams(window.location.search).get('mode');
      if (param === 'demo' || param === 'local') setModeState(param);
    };
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  const value = useMemo<FeatureFlagContextValue>(
    () => ({
      mode,
      setMode,
      toggleMode,
      flags: {
        demo_mode: mode === 'demo',
        local_full_stack: mode === 'local',
        show_gpu_telemetry: true,
        show_patch_status: true,
      },
    }),
    [mode, setMode, toggleMode],
  );

  return <FeatureFlagContext.Provider value={value}>{children}</FeatureFlagContext.Provider>;
}

export function useAppMode() {
  const ctx = useContext(FeatureFlagContext);
  if (!ctx) throw new Error('useAppMode must be used inside FeatureFlagProvider');
  return ctx;
}

export function useFeatureFlag(flag: keyof FeatureFlags): boolean {
  return useAppMode().flags[flag];
}
