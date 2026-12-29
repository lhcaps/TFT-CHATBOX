// Pure domain entities for TFT Opening Encounters / Portals.

export type EncounterId =
  | 'standard'
  | 'scuttle_puddle'
  | 'prismatic_party'
  | 'artifact_anvil'
  | 'spatula_start'
  | 'three_cost_start';

export interface EncounterMeta {
  id: EncounterId;
  shortVi: string;
  shortEn: string;
  nameVi: string;
  nameEn: string;
  noteVi: string;
  noteEn: string;
  pveBonusGold: number;
  econAugPenalty: number;
  combatAugBoost: number;
  spatBonus: number;
}
