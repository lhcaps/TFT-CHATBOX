// Lazy loader for anonymized real VN2 Challenger snapshot (optional, graceful null fallback).

export interface Vn2UnitItemEntry {
  item_id: string;
  count: number;
  pick_rate: number;
}

export interface Vn2CompStat {
  comp_key: string;
  traits: string[];
  carry_id: string;
  patch: string;
  region: string;
  sample_size: number;
  avg_placement: number;
  top4_rate: number;
  win_rate: number;
  top_items_json: Array<{ item_id: string; count: number }>;
}

export interface Vn2ChallengerSnapshot {
  mode: string;
  region: string;
  patch: string;
  generated_at: string;
  matches_parsed: number;
  boards_parsed: number;
  min_sample: number;
  comp_stats: Vn2CompStat[];
  unit_item_stats: Record<string, { sample_size: number; top_items: Vn2UnitItemEntry[] }>;
}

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
