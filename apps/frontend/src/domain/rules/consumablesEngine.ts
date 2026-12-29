// One-time TFT Consumables & Completed Item Bag engine (with Undo compatibility).
// Supports: Magnetic Remover, Reforger, Champion Duplicator, Lesser Duplicator (<=3g), Anvil.

import type { Set19ChampionFull, Set19ItemFull, UiLang } from '../entities/tft';
import type { BenchUnit } from './benchEngine';
import { canEquipItem, type BuilderIndex, type HexUnit } from './boardRules';

export type ConsumableKind =
  | 'magnetic_remover'
  | 'reforger'
  | 'duplicator'
  | 'lesser_duplicator'
  | 'anvil';

export interface ConsumableMeta {
  id: ConsumableKind;
  nameEn: string;
  nameVi: string;
  shortEn: string;
  shortVi: string;
  descEn: string;
  descVi: string;
}

export const CONSUMABLES_META: ConsumableMeta[] = [
  {
    id: 'magnetic_remover',
    nameEn: 'Magnetic Remover',
    nameVi: 'Nam Châm Ma Thuật',
    shortEn: 'Rm',
    shortVi: 'Tháo',
    descEn: 'Un-equip all items into the Completed Item Bag.',
    descVi: 'Tháo toàn bộ đồ của tướng về Túi Đồ Hoàn Chỉnh.',
  },
  {
    id: 'reforger',
    nameEn: 'Reforger',
    nameVi: 'Búa Rèn',
    shortEn: 'Rfg',
    shortVi: 'Rèn',
    descEn: 'Swap an item to the replacement rolled in-game (or random same-tier).',
    descVi: 'Đổi trang bị sang món mới cùng bậc (tự chọn hoặc ngẫu nhiên).',
  },
  {
    id: 'duplicator',
    nameEn: 'Champion Duplicator',
    nameVi: 'Máy Nhân Bản',
    shortEn: 'Dup',
    shortVi: 'NB',
    descEn: 'Spawn a 1★ copy of any unit onto the Bench.',
    descVi: 'Tạo thêm 1 bản sao 1★ của tướng bất kỳ xuống Hàng Chờ.',
  },
  {
    id: 'lesser_duplicator',
    nameEn: 'Lesser Duplicator (<=3g)',
    nameVi: 'Máy Nhân Bản Nhỏ (<=3g)',
    shortEn: 'LDp',
    shortVi: 'NB3',
    descEn: 'Spawn a 1★ copy of a 1g-3g unit onto the Bench.',
    descVi: 'Tạo bản sao 1★ cho tướng 1g-3g xuống Hàng Chờ.',
  },
  {
    id: 'anvil',
    nameEn: 'Item Anvil',
    nameVi: 'Đe Rèn',
    shortEn: 'Anv',
    shortVi: 'Đe',
    descEn: 'Add a Component, Combined, or Ornn Artifact item to shelf/bag.',
    descVi: 'Thêm Mảnh, Đồ Hoàn Chỉnh hoặc Tạo Tác Ornn vào túi.',
  },
];

export type UnitTargetRef =
  | { kind: 'board'; row: number; col: number }
  | { kind: 'bench'; benchIdx: number };

export function splitItemsToShelves(
  itemIds: string[],
  completedBag: string[],
  heldComponents: string[],
  index: BuilderIndex,
): { completedBag: string[]; heldComponents: string[] } {
  const nextBag = [...completedBag];
  const nextComps = [...heldComponents];
  for (const iid of itemIds) {
    const meta = index.itemsById.get(iid);
    if (!meta) continue;
    if (meta.tier === 'component') {
      if (nextComps.length < 8) nextComps.push(iid);
      else nextBag.push(iid);
    } else {
      nextBag.push(iid);
    }
  }
  return { completedBag: nextBag.slice(-24), heldComponents: nextComps.slice(0, 8) };
}

export function applyMagneticRemover(
  units: HexUnit[],
  bench: Array<BenchUnit | null>,
  target: UnitTargetRef,
  completedBag: string[],
  heldComponents: string[],
  index: BuilderIndex,
): {
  units: HexUnit[];
  bench: Array<BenchUnit | null>;
  completedBag: string[];
  heldComponents: string[];
  removedCount: number;
} {
  if (target.kind === 'board') {
    const idx = units.findIndex((u) => u.row === target.row && u.col === target.col);
    if (idx < 0 || units[idx].itemIds.length === 0) {
      return { units, bench, completedBag, heldComponents, removedCount: 0 };
    }
    const removed = [...units[idx].itemIds];
    const nextUnits = units.map((u, i) => (i === idx ? { ...u, itemIds: [] } : u));
    const shelves = splitItemsToShelves(removed, completedBag, heldComponents, index);
    return {
      units: nextUnits,
      bench,
      completedBag: shelves.completedBag,
      heldComponents: shelves.heldComponents,
      removedCount: removed.length,
    };
  }

  const slot = bench[target.benchIdx];
  if (!slot || slot.itemIds.length === 0) {
    return { units, bench, completedBag, heldComponents, removedCount: 0 };
  }
  const removed = [...slot.itemIds];
  const nextBench = bench.map((b, i) => (i === target.benchIdx && b ? { ...b, itemIds: [] } : b));
  const shelves = splitItemsToShelves(removed, completedBag, heldComponents, index);
  return {
    units,
    bench: nextBench,
    completedBag: shelves.completedBag,
    heldComponents: shelves.heldComponents,
    removedCount: removed.length,
  };
}

export function getAnvilPool(
  tier: 'component' | 'combined' | 'artifact',
  index: BuilderIndex,
): Set19ItemFull[] {
  if (tier === 'component') return index.components;
  if (tier === 'artifact') return index.artifacts;
  return index.standardItems;
}

export function getReforgeCandidates(
  itemId: string,
  index: BuilderIndex,
  unitMeta?: Set19ChampionFull,
  otherItemIds?: string[],
): Set19ItemFull[] {
  const cur = index.itemsById.get(itemId);
  let pool: Set19ItemFull[];
  if (!cur) pool = index.standardItems.filter((i) => i.id !== itemId);
  else if (cur.tier === 'component') pool = index.components.filter((i) => i.id !== itemId);
  else if (cur.tier === 'artifact') pool = index.artifacts.filter((i) => i.id !== itemId);
  else if (cur.tier === 'radiant') pool = index.radiants.filter((i) => i.id !== itemId);
  else if (cur.tier === 'emblem') pool = index.emblems.filter((i) => i.id !== itemId);
  else pool = index.standardItems.filter((i) => i.id !== itemId);

  if (unitMeta && otherItemIds) {
    return pool.filter((cand) => canEquipItem(unitMeta, cand, otherItemIds, index).ok);
  }
  return pool;
}

export function applyReforgerItem(
  itemId: string,
  replacementId: string | null,
  index: BuilderIndex,
  rng: () => number = Math.random,
  unitMeta?: Set19ChampionFull,
  otherItemIds?: string[],
): Set19ItemFull | null {
  const pool = getReforgeCandidates(itemId, index, unitMeta, otherItemIds);
  if (pool.length === 0) return null;
  if (replacementId) {
    const picked = pool.find((i) => i.id === replacementId);
    if (picked) return picked;
    if (unitMeta && otherItemIds) return null;
    const raw = index.itemsById.get(replacementId);
    if (raw) return raw;
  }
  const idx = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
  return pool[idx];
}

export function applyDuplicator(
  _units: HexUnit[],
  bench: Array<BenchUnit | null>,
  unitId: string,
  lesser: boolean,
  index: BuilderIndex,
  lang: UiLang = 'vi',
): { ok: true; bench: Array<BenchUnit | null>; benchIdx: number } | { ok: false; reason: string } {
  const meta = index.unitsById.get(unitId);
  if (!meta) {
    return {
      ok: false,
      reason: lang === 'vi' ? 'Không tìm thấy tướng.' : 'Unit not found.',
    };
  }
  if (lesser && meta.cost > 3) {
    return {
      ok: false,
      reason:
        lang === 'vi'
          ? `Máy Nhân Bản Nhỏ chỉ dùng cho tướng 1g-3g (${meta.viName} giá ${meta.cost}g).`
          : `Lesser Duplicator only works on 1g-3g units (${meta.displayName} is ${meta.cost}g).`,
    };
  }
  const emptyIdx = bench.findIndex((b) => b === null);
  if (emptyIdx < 0) {
    return {
      ok: false,
      reason:
        lang === 'vi'
          ? 'Hàng chờ đã đầy (9/9 ô). Hãy gộp hoặc bán 1 tướng trước.'
          : 'Bench is full (9/9). Merge or sell a unit first.',
    };
  }
  const nextBench = bench.map((b, i) =>
    i === emptyIdx ? { unitId, star: 1 as const, itemIds: [] } : b,
  );
  return { ok: true, bench: nextBench, benchIdx: emptyIdx };
}
