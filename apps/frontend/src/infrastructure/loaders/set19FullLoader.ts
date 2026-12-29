// Lazy loader & in-memory cache for full bilingual Set 19 (Prismatic Tour · Patch 19.2b) metadata.

import type {
  AbilityScalingRow,
  CatalystUnlockLink,
  ComponentCraftLink,
  ItemTier,
  Set19AugmentFull,
  Set19ChampionFull,
  Set19FullData,
  Set19ItemFull,
  Set19LookupMaps,
  Set19PatchEntry,
  Set19PrismaticQuestFull,
  Set19TraitFull,
  TraitEffectRow,
  TraitRosterUnit,
} from '../../domain/entities/tft';

export type {
  AbilityScalingRow,
  CatalystUnlockLink,
  ComponentCraftLink,
  ItemTier,
  Set19AugmentFull,
  Set19ChampionFull,
  Set19FullData,
  Set19ItemFull,
  Set19LookupMaps,
  Set19PatchEntry,
  Set19PrismaticQuestFull,
  Set19TraitFull,
  TraitEffectRow,
  TraitRosterUnit,
};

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
