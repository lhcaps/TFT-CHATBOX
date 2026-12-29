// Lazy loader for anonymized real VN2 Challenger snapshot (optional, graceful null fallback).

import type { Vn2ChallengerSnapshot, Vn2CompStat, Vn2UnitItemEntry } from '../../domain/entities/tft';

export type { Vn2ChallengerSnapshot, Vn2CompStat, Vn2UnitItemEntry };

let cachedSnapshot: Vn2ChallengerSnapshot | null = null;
let loadedOnce = false;
let inflight: Promise<Vn2ChallengerSnapshot | null> | null = null;

export function getVn2SnapshotCached(): Vn2ChallengerSnapshot | null {
  return cachedSnapshot;
}

export async function loadVn2Snapshot(): Promise<Vn2ChallengerSnapshot | null> {
  if (loadedOnce) return cachedSnapshot;
  if (inflight) return inflight;
  inflight = fetch('/data/vn2_challenger_snapshot.json')
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as Vn2ChallengerSnapshot;
      if (!data || typeof data.boards_parsed !== 'number') return null;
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
