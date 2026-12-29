// Pure domain entities for TFT Opening Encounters / Portals (Set 19: Prismatic Tour).

export type EncounterCategory =
  | 'standard'
  | 'econ_crab'
  | 'augment_tier'
  | 'items_anvil'
  | 'emblems_golem'
  | 'hp_opener';

export type EncounterId =
  | 'standard'
  | 'scuttle_puddle'
  | 'crab_rave'
  | 'gold_subscription'
  | 'loot_subscription'
  | 'prismatic_party'
  | 'prismatic_prelude'
  | 'prismatic_finale'
  | 'golden_gala'
  | 'artifact_anvil'
  | 'component_anvils'
  | 'completed_anvil'
  | 'spatula_start'
  | 'trainer_golems'
  | 'radiant_blessing'
  | 'three_cost_start'
  | 'two_star_opener';

export type AugmentTierFilter = 'all' | 'Silver' | 'Gold' | 'Prismatic';

export interface EncounterMeta {
  id: EncounterId;
  category: EncounterCategory;
  shortVi: string;
  shortEn: string;
  nameVi: string;
  nameEn: string;
  noteVi: string;
  noteEn: string;
  pveBonusGold: number;
  stageStartBonusGold: number;
  stageStartLootCue: boolean;
  econAugPenalty: number;
  combatAugBoost: number;
  spatBonus: number;
  autoAugmentTierByStage?: Partial<Record<number, 'Gold' | 'Prismatic'>>;
  quickAnvilTier?: 'component' | 'combined' | 'artifact';
  hasGolemEmblems?: boolean;
  hpMilestone?: number;
  stage57WarningVi?: string;
  stage57WarningEn?: string;
}
