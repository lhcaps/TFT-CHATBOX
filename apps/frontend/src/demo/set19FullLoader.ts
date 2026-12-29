// Lazy loader & in-memory cache for full bilingual Set 19 (Prismatic Tour · Patch 19.2b) metadata.
// Loaded from /data/set19_full_demo.json so the main JS bundle stays lean.

import type { ChampionStats } from '../api/types';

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

let cachedData: Set19FullData | null = null;
let cachedMaps: Set19LookupMaps | null = null;
let inflightPromise: Promise<Set19FullData> | null = null;

export function buildSet19Maps(data: Set19FullData): Set19LookupMaps {
  const championById = new Map<string, Set19ChampionFull>();
  const traitById = new Map<string, Set19TraitFull>();
  const traitByName = new Map<string, Set19TraitFull>();
  const itemById = new Map<string, Set19ItemFull>();
  const augmentById = new Map<string, Set19AugmentFull>();

  for (const c of data.champions) championById.set(c.id, c);
  for (const t of data.traits) {
    traitById.set(t.id, t);
    traitByName.set(t.name.toLowerCase(), t);
    traitByName.set(t.viName.toLowerCase(), t);
  }
  for (const i of data.items) itemById.set(i.id, i);
  for (const a of data.augments) augmentById.set(a.id, a);

  return { championById, traitById, traitByName, itemById, augmentById };
}

export function getSet19Cached(): Set19FullData | null {
  return cachedData;
}

export function getSet19Maps(): Set19LookupMaps | null {
  if (!cachedMaps && cachedData) {
    cachedMaps = buildSet19Maps(cachedData);
  }
  return cachedMaps;
}

export async function loadSet19FullData(): Promise<Set19FullData> {
  if (cachedData) return cachedData;
  if (inflightPromise) return inflightPromise;

  inflightPromise = fetch('/data/set19_full_demo.json')
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Failed to load Set 19 dataset (${res.status})`);
      }
      const data = (await res.json()) as Set19FullData;
      cachedData = data;
      cachedMaps = buildSet19Maps(data);
      return data;
    })
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}
