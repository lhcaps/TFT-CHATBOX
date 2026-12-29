// Lazy loader for anonymized dual-region (VN2 + KR) Challenger meta intelligence snapshot.

import type {
  ChallengerMetaSnapshot,
  MetaCompStat,
  UnitCooccurrencePartner,
  UnitItemEntry,
  UnitItemTrio,
} from '../../domain/entities/tft';

export type {
  ChallengerMetaSnapshot,
  MetaCompStat,
  UnitCooccurrencePartner,
  UnitItemEntry,
  UnitItemTrio,
};

let cachedSnapshot: ChallengerMetaSnapshot | null = null;
let loadedOnce = false;
let inflight: Promise<ChallengerMetaSnapshot | null> | null = null;

export function getMetaSnapshotCached(): ChallengerMetaSnapshot | null {
  return cachedSnapshot;
}

export async function loadMetaSnapshot(): Promise<ChallengerMetaSnapshot | null> {
  if (loadedOnce) return cachedSnapshot;
  if (inflight) return inflight;
  inflight = fetch('/data/challenger_meta_snapshot.json')
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as ChallengerMetaSnapshot;
      if (!data || !data.meta || typeof data.meta.boards_parsed !== 'number') return null;
      cachedSnapshot = data;
      return data;
    })
    .catch(() => null)
    .finally(() => {
      loadedOnce = true;
      inflight = null;
    });
  return inflight;
}
