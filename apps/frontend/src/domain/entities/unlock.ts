// Pure domain entities for the Set 19 32-Unlock evaluation engine.

import type { Set19ChampionFull } from './tft';

export type UnlockEvalStatus = 'unlocked' | 'ready' | 'in_progress' | 'locked';

export interface UnlockProgressInfo {
  unit: Set19ChampionFull;
  status: UnlockEvalStatus;
  levelMet: boolean;
  reqLevel: number | null;
  isManual: boolean;
  isAutoEvaluated: boolean;
  progressLabel: string | null;
  progressPct: number; // 0..100
  questText: string;
  questVi: string;
  catalystIds: string[];
  missingCatalystIds: string[];
}

export interface CatalystStatusInfo {
  unitId: string;
  targets: UnlockProgressInfo[];
  hasLockedTarget: boolean;
}

export interface UnlockEvalReport {
  byUnitId: Map<string, UnlockProgressInfo>;
  activeList: UnlockProgressInfo[];
  catalystsByUnitId: Map<string, CatalystStatusInfo>;
  badgeCount: number;
}
