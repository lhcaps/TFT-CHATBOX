// Pure domain entities for the 4x7 Hex Builder state and rule outputs.

import type {
  Set19ChampionFull,
  Set19FullData,
  Set19ItemFull,
  Set19TraitFull,
} from './tft';
import type { EncounterId } from './encounter';

export type StageKey = 'stage2' | 'stage3' | 'stage4' | 'stage5';
export type BuilderDensity = 'basic' | 'pro';

export interface HexUnit {
  unitId: string;
  row: number; // 0 (front) .. 3 (back)
  col: number; // 0 .. 6
  star: 1 | 2 | 3 | 4;
  itemIds: string[];
}

export interface BenchUnit {
  unitId: string;
  star: 1 | 2 | 3 | 4;
  itemIds: string[];
}

export interface BuilderSnapshot {
  stage: StageKey;
  level: number;
  units: HexUnit[];
  bench?: Array<BenchUnit | null>;
  heldComponents: string[];
  completedItemBag?: string[];
  augments: string[];
  unlockedUnitIds?: string[];
  encounterId?: EncounterId;
  golemEmblems?: string[];
  manualExtraSlots?: number;
}

export interface BuilderIndex {
  data: Set19FullData;
  unitsById: Map<string, Set19ChampionFull>;
  itemsById: Map<string, Set19ItemFull>;
  traitsById: Map<string, Set19TraitFull>;
  traitsByName: Map<string, Set19TraitFull>;
  components: Set19ItemFull[];
  standardItems: Set19ItemFull[];
  emblems: Set19ItemFull[];
  artifacts: Set19ItemFull[];
  radiants: Set19ItemFull[];
  componentPairMap: Map<string, Set19ItemFull>;
  standardToRadiantMap: Map<string, string>;
  radiantToStandardMap: Map<string, string>;
  uniqueItemBaseIds: Set<string>;
}

export interface ActiveTraitStatus {
  trait: Set19TraitFull;
  count: number;
  reached: number;
  nextMin: number | null;
  active: boolean;
  deadWeight: boolean;
  effectTextEn: string;
  effectTextVi: string;
}

export interface PositioningWarning {
  row: number;
  col: number;
  unitId: string;
  kind: 'melee_back' | 'ranged_front';
  msgVi: string;
  msgEn: string;
}

export interface BreakpointCloser {
  unit: Set19ChampionFull;
  closesTraits: string[];
  closesTraitsVi: string[];
  secondaryTraits: string[];
  secondaryTraitsVi: string[];
  score: number;
}

export interface UtilityStatus {
  active: boolean;
  providers: string[];
  fixItemIds: string[];
}

export interface BoardUtilityReport {
  sunder: UtilityStatus; // Armor Shred (Giam Giap)
  shred: UtilityStatus;  // MR Shred (Giam Khang)
  wound: UtilityStatus;  // Anti-Heal (Vet Thuong Sau)
}
