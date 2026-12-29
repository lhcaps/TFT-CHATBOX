// Compact URL hash codec for sharing Hexline Builder snapshots (incl. unlockedUnitIds, encounter, extra slots).

import type { BenchUnit, BuilderIndex, BuilderSnapshot, HexUnit, StageKey } from '../../domain/entities/builder';
import type { EncounterId } from '../../domain/entities/encounter';
import { VALID_ENCOUNTER_IDS } from '../../domain/rules/encounterEngine';

export function encodeBoardHash(snap: BuilderSnapshot): string {
  const compact: {
    s: StageKey;
    l: number;
    u: Array<[string, number, number, string[], number]>;
    c: string[];
    a: string[];
    b?: Array<[number, string, number, string[]]>;
    g?: string[];
    ul?: string[];
    e?: EncounterId;
    ge?: string[];
    x?: number;
  } = {
    s: snap.stage,
    l: snap.level,
    u: snap.units.map((u) => [u.unitId, u.row, u.col, u.itemIds, u.star ?? 1]),
    c: snap.heldComponents,
    a: snap.augments,
  };
  if (snap.bench && snap.bench.some(Boolean)) {
    compact.b = snap.bench
      .map((slot, idx) =>
        slot
          ? ([idx, slot.unitId, slot.star ?? 1, slot.itemIds] as [number, string, number, string[]])
          : null,
      )
      .filter((x): x is [number, string, number, string[]] => x !== null);
  }
  if (snap.completedItemBag && snap.completedItemBag.length > 0) {
    compact.g = snap.completedItemBag.slice(0, 16);
  }
  if (snap.unlockedUnitIds && snap.unlockedUnitIds.length > 0) {
    compact.ul = snap.unlockedUnitIds.slice(0, 32);
  }
  if (snap.encounterId && snap.encounterId !== 'standard') {
    compact.e = snap.encounterId;
  }
  if (snap.golemEmblems && snap.golemEmblems.length > 0) {
    compact.ge = snap.golemEmblems.slice(0, 3);
  }
  if (snap.manualExtraSlots && snap.manualExtraSlots > 0) {
    compact.x = Math.min(3, snap.manualExtraSlots);
  }
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return '#b=' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeBoardHash(hash: string, index: BuilderIndex): BuilderSnapshot | null {
  if (!hash || !hash.startsWith('#b=')) return null;
  try {
    const b64 = hash.slice(3).replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const raw = JSON.parse(new TextDecoder().decode(bytes)) as {
      s?: string;
      l?: number;
      u?: Array<[string, number, number, string[], number?]>;
      c?: string[];
      a?: string[];
      b?: Array<[number, string, number?, string[]?]>;
      g?: string[];
      ul?: string[];
      e?: string;
      ge?: string[];
      x?: number;
    };
    const stage: StageKey =
      raw.s === 'stage2' || raw.s === 'stage3' || raw.s === 'stage4' || raw.s === 'stage5'
        ? raw.s
        : 'stage2';
    const level = Math.max(3, Math.min(10, Number(raw.l) || 4));
    const units: HexUnit[] = [];
    for (const row of raw.u ?? []) {
      const [unitId, r, c, items, starRaw] = row;
      if (!index.unitsById.has(unitId)) continue;
      if (r < 0 || r > 3 || c < 0 || c > 6) continue;
      const validItems = (Array.isArray(items) ? items : [])
        .filter((iid) => index.itemsById.has(iid))
        .slice(0, 3);
      const star = (starRaw === 2 || starRaw === 3 || starRaw === 4 ? starRaw : 1) as 1 | 2 | 3 | 4;
      units.push({ unitId, row: r, col: c, star, itemIds: validItems });
    }
    const heldComponents = (Array.isArray(raw.c) ? raw.c : [])
      .filter((cid) => index.itemsById.get(cid)?.tier === 'component')
      .slice(0, 8);
    const augments = (Array.isArray(raw.a) ? raw.a : []).slice(0, 3);
    const completedItemBag = (Array.isArray(raw.g) ? raw.g : [])
      .filter((iid) => index.itemsById.has(iid))
      .slice(0, 16);
    const unlockedUnitIds = (Array.isArray(raw.ul) ? raw.ul : [])
      .filter((uid) => Boolean(index.unitsById.get(uid)?.unlock))
      .slice(0, 32);
    const encounterId: EncounterId =
      raw.e && VALID_ENCOUNTER_IDS.has(raw.e as EncounterId) ? (raw.e as EncounterId) : 'standard';
    const golemEmblems = (Array.isArray(raw.ge) ? raw.ge : [])
      .filter((tid) => index.traitsById.has(tid))
      .slice(0, 3);
    const manualExtraSlots = Math.max(0, Math.min(3, Number(raw.x) || 0));
    let bench: Array<BenchUnit | null> | undefined = undefined;
    if (Array.isArray(raw.b) && raw.b.length > 0) {
      bench = Array.from({ length: 9 }, () => null);
      for (const entry of raw.b) {
        const [slotIdx, unitId, starRaw, items] = entry;
        if (slotIdx < 0 || slotIdx > 8 || !index.unitsById.has(unitId)) continue;
        const validItems = (Array.isArray(items) ? items : [])
          .filter((iid) => index.itemsById.has(iid))
          .slice(0, 3);
        const star = (starRaw === 2 || starRaw === 3 || starRaw === 4 ? starRaw : 1) as 1 | 2 | 3 | 4;
        bench[slotIdx] = { unitId, star, itemIds: validItems };
      }
    }
    return {
      stage,
      level,
      units,
      heldComponents,
      augments,
      ...(completedItemBag.length > 0 ? { completedItemBag } : {}),
      ...(bench ? { bench } : {}),
      ...(unlockedUnitIds.length > 0 ? { unlockedUnitIds } : {}),
      ...(encounterId !== 'standard' ? { encounterId } : {}),
      ...(golemEmblems.length > 0 ? { golemEmblems } : {}),
      ...(manualExtraSlots > 0 ? { manualExtraSlots } : {}),
    };
  } catch {
    return null;
  }
}
