// Pure domain entities for TFT Set 19: Prismatic Tour (Patch 19.2b) and VN2 Challenger snapshots.

export type Role = 'system' | 'user' | 'assistant' | 'tool';
export type Mode = 'normal' | 'rag' | 'coach';
export type UiTab = 'codex' | 'coach' | 'builder';
export type UiLang = 'en' | 'vi';

export interface ChampionStats {
  hp?: number | null;
  ad?: number;
  as?: number;
  armor?: number;
  mr?: number;
  mana?: string;
  range?: number;
  critChance?: number;
  critMultiplier?: number;
}

export interface AbilityScalingRow {
  label: string;
  values: string;
}

export interface CatalystUnlockLink {
  id: string;
  name: string;
  viName: string;
  cost: number;
  icon: string;
  reqLevel: number | null;
  quest: string;
  questVi: string;
}

export interface Set19ChampionFull {
  id: string;
  apiName: string;
  name: string;
  displayName: string;
  viName: string;
  cost: number;
  traits: string[];
  viTraits: string[];
  role: string;
  cardRole: 'carry' | 'tank' | 'support' | 'flex';
  icon: string;
  stats: ChampionStats & {
    critChance?: number;
    critMultiplier?: number;
  };
  specialNote?: string;
  specialNoteVi?: string;
  abilityName: string;
  abilityViName: string;
  abilityDesc: string;
  abilityViDesc: string;
  abilitySummary: string;
  abilityScaling: AbilityScalingRow[];
  unlock?: {
    reqLevel: number | null;
    category: string;
    quest: string;
    questVi: string;
    tip: string;
    tipVi: string;
  };
  unlocksUnits?: CatalystUnlockLink[];
}

export interface TraitEffectRow {
  minUnits: number;
  style: number;
  textEn: string;
  textVi: string;
  variables: Record<string, number>;
}

export interface TraitRosterUnit {
  id: string;
  name: string;
  viName: string;
  cost: number;
  icon: string;
}

export interface Set19TraitFull {
  id: string;
  apiName: string;
  name: string;
  viName: string;
  category: 'band' | 'class' | 'solo_artist' | 'system';
  icon: string;
  breakpoints: number[];
  desc: string;
  viDesc: string;
  effects: TraitEffectRow[];
  units: TraitRosterUnit[];
}

export interface ComponentCraftLink {
  id: string;
  name: string;
  viName: string;
  tier: 'combined' | 'emblem';
  partnerId: string;
  partnerName: string;
  partnerViName: string;
  icon: string;
}

export type ItemTier = 'component' | 'combined' | 'radiant' | 'artifact' | 'emblem';

export interface Set19ItemFull {
  id: string;
  apiName: string;
  name: string;
  viName: string;
  tier: ItemTier;
  category: 'AD' | 'AP' | 'Tank' | 'Support' | 'Emblem';
  icon: string;
  componentIds: string[];
  recipe: string[];
  viRecipe: string[];
  stats: string[];
  desc: string;
  viDesc: string;
  effects: Record<string, number>;
  grantsTraitId?: string;
  crafts?: ComponentCraftLink[];
}

export interface Set19AugmentFull {
  id: string;
  apiName: string;
  name: string;
  viName: string;
  desc: string;
  viDesc: string;
  tier: 'Silver' | 'Gold' | 'Prismatic';
  isHero: boolean;
  isPrismaticTour: boolean;
  icon: string;
}

export interface Set19PrismaticQuestFull {
  band: string;
  augment: string;
  requirement: string;
  requirementVi: string;
  reward: string;
  rewardVi: string;
  difficulty: string;
}

export interface Set19PatchEntry {
  date: string;
  type: string;
  summary: string;
  champions: Record<string, string[]>;
  items: Record<string, string[]>;
}

export interface Set19FullData {
  metadata: {
    set: number;
    setName: string;
    patch: string;
    counts: {
      champions: number;
      traits: number;
      items: number;
      components: number;
      combined: number;
      radiants: number;
      artifacts: number;
      emblems: number;
      augments: number;
      unlocks: number;
      prismaticQuests: number;
    };
  };
  champions: Set19ChampionFull[];
  traits: Set19TraitFull[];
  items: Set19ItemFull[];
  augments: Set19AugmentFull[];
  prismaticQuests: Set19PrismaticQuestFull[];
  patchDeltas: Record<string, Set19PatchEntry>;
}

export interface Set19LookupMaps {
  championById: Map<string, Set19ChampionFull>;
  traitById: Map<string, Set19TraitFull>;
  traitByName: Map<string, Set19TraitFull>;
  itemById: Map<string, Set19ItemFull>;
  augmentById: Map<string, Set19AugmentFull>;
}

export interface UnitItemEntry {
  item_id: string;
  count: number;
  pick_rate: number;
  avg_placement?: number;
}

export interface UnitItemTrio {
  items: [string, string, string];
  count: number;
  avg_placement: number;
  top4_rate: number;
}

export interface UnitCooccurrencePartner {
  unit_id: string;
  co_rate: number;
  count: number;
  avg_placement: number;
  is_cross_trait: boolean;
}

export interface MetaCompStat {
  comp_key: string;
  traits: string[];
  primary_carry: string;
  core_units: string[];
  sample_size: number;
  avg_placement: number;
  top4_rate: number;
  win_rate: number;
  avg_level: number;
  top_items: string[];
  region_split: Record<string, number>;
}

export interface ChallengerMetaSnapshot {
  meta: {
    mode: string;
    regions: string[];
    region_counts: Record<string, number>;
    tier: string;
    matches_parsed: number;
    boards_parsed: number;
    date_from: string;
    date_to: string;
    patch_window: string;
    generated_at: string;
    min_sample: number;
  };
  comp_stats: MetaCompStat[];
  unit_item_stats: Record<string, { sample_size: number; top_items: UnitItemEntry[] }>;
  unit_item_trios: Record<string, UnitItemTrio[]>;
  unit_cooccurrence: Record<string, UnitCooccurrencePartner[]>;
}

// Legacy aliases kept for minimal churn during migration
export type Vn2UnitItemEntry = UnitItemEntry;
export type Vn2CompStat = MetaCompStat;
export type Vn2ChallengerSnapshot = ChallengerMetaSnapshot;
