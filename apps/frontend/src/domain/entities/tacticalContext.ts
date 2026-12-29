// Pure contract describing live Builder/Match state sent to /api/chat in LOCAL mode.

import type { EconVerdictCode } from './match';
import type { UnlockEvalStatus } from './unlock';

export interface BoardContextUnit {
  id: string;
  name: string;
  star: number;
  row: number;
  col: number;
  items: string[];
}

export interface BoardContextBenchUnit {
  id: string;
  name: string;
  star: number;
}

export interface BoardContextUnlockState {
  id: string;
  name: string;
  status: UnlockEvalStatus;
  reqLevel: number | null;
  progress: string | null;
}

export interface BoardContextPayload {
  round: string;
  stage: string;
  level: number;
  xp: number;
  hp: number;
  livesLeft: number;
  gold: number;
  interest: number;
  maxInterest: number;
  streak: number;
  econVerdict: EconVerdictCode;
  board: BoardContextUnit[];
  bench: BoardContextBenchUnit[];
  heldComponents: string[];
  completedBag: string[];
  augments: string[];
  activeTraits: Array<{ id: string; name: string; count: number; reached: number }>;
  missingUtility: string[];
  unlockStates: BoardContextUnlockState[];
  topPlaybook: { id: string; name: string; carryId: string; matchPct: number } | null;
  vn2Ref: { patch: string; boardsParsed: number; topComps: string[] } | null;
}
