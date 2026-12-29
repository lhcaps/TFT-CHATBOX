// Deterministic TFT Set 19 board rules, trait deduplication, emblem guards,
// positioning heuristics, +1 breakpoint closers, utility scan, and URL hash codec.

import type {
  Set19ChampionFull,
  Set19FullData,
  Set19ItemFull,
  Set19TraitFull,
} from '../demo/set19FullLoader';
import type { ClassifiedAugment } from './augmentClassifier';

export type StageKey = 'stage2' | 'stage3' | 'stage4' | 'stage5';
export type BuilderDensity = 'basic' | 'pro';

export interface HexUnit {
  unitId: string;
  row: number; // 0 (front) .. 3 (back)
  col: number; // 0 .. 6
  star: 1 | 2 | 3 | 4;
  itemIds: string[];
}

export interface BuilderSnapshot {
  stage: StageKey;
  level: number;
  units: HexUnit[];
  bench?: Array<{ unitId: string; star: 1 | 2 | 3 | 4; itemIds: string[] } | null>;
  heldComponents: string[];
  completedItemBag?: string[];
  augments: string[];
}

export interface BuilderIndex {
  data: Set19FullData;
  unitsById: Map<string, Set19ChampionFull>;
  itemsById: Map<string, Set19ItemFull>;
  traitsById: Map<string, Set19TraitFull>;
  traitsByName: Map<string, Set19TraitFull>;
  components: Set19ItemFull[];
  standardItems: Set19ItemFull[];
  emblems: Set19ItemFull[];
  artifacts: Set19ItemFull[];
  radiants: Set19ItemFull[];
  componentPairMap: Map<string, Set19ItemFull>;
  standardToRadiantMap: Map<string, string>;
  radiantToStandardMap: Map<string, string>;
  uniqueItemBaseIds: Set<string>;
}

export interface ActiveTraitStatus {
  trait: Set19TraitFull;
  count: number;
  reached: number;
  nextMin: number | null;
  active: boolean;
  deadWeight: boolean;
  effectTextEn: string;
  effectTextVi: string;
}

export interface PositioningWarning {
  row: number;
  col: number;
  unitId: string;
  kind: 'melee_back' | 'ranged_front';
  msgVi: string;
  msgEn: string;
}

export interface BreakpointCloser {
  unit: Set19ChampionFull;
  closesTraits: string[];
  closesTraitsVi: string[];
  secondaryTraits: string[];
  secondaryTraitsVi: string[];
  score: number;
}

export interface UtilityStatus {
  active: boolean;
  providers: string[];
  fixItemIds: string[];
}

export interface BoardUtilityReport {
  sunder: UtilityStatus; // Armor Shred (Giam Giap)
  shred: UtilityStatus;  // MR Shred (Giam Khang)
  wound: UtilityStatus;  // Anti-Heal (Vet Thuong Sau)
}

export const STAGE_LABELS: Record<StageKey, { num: string; en: string; vi: string; defaultLevel: number }> = {
  stage2: { num: '2', en: 'Stage 2', vi: 'Vòng 2', defaultLevel: 4 },
  stage3: { num: '3', en: 'Stage 3', vi: 'Vòng 3', defaultLevel: 6 },
  stage4: { num: '4', en: 'Stage 4', vi: 'Vòng 4', defaultLevel: 8 },
  stage5: { num: '5', en: 'Stage 5', vi: 'Vòng 5', defaultLevel: 9 },
};

export const UTILITY_FIX_ITEMS = {
  sunder: ['last_whisper', 'evenshroud'],
  shred: ['void_staff', 'ionic_spark', 'evenshroud'],
  wound: ['sunfire_cape', 'morellonomicon', 'red_buff'],
} as const;

export function makePairKey(a: string, b: string): string {
  return a <= b ? `${a}+${b}` : `${b}+${a}`;
}

export function buildBuilderIndex(data: Set19FullData): BuilderIndex {
  const unitsById = new Map<string, Set19ChampionFull>();
  const itemsById = new Map<string, Set19ItemFull>();
  const traitsById = new Map<string, Set19TraitFull>();
  const traitsByName = new Map<string, Set19TraitFull>();
  const componentPairMap = new Map<string, Set19ItemFull>();

  for (const c of data.champions) unitsById.set(c.id, c);
  for (const t of data.traits) {
    traitsById.set(t.id, t);
    traitsByName.set(t.name.toLowerCase(), t);
  }
  for (const i of data.items) itemsById.set(i.id, i);

  const components = data.items.filter((i) => i.tier === 'component');
  // Exclude 16 legacy non-Set-19 *_emblem placeholders inside tier === 'combined'
  const standardItems = data.items.filter(
    (i) =>
      i.tier === 'combined' &&
      !i.componentIds.includes('spatula') &&
      !i.componentIds.includes('frying_pan'),
  );
  const emblems = data.items.filter((i) => i.tier === 'emblem');
  const artifacts = data.items.filter((i) => i.tier === 'artifact');
  const radiants = data.items.filter((i) => i.tier === 'radiant');

  for (const item of standardItems) {
    if (item.componentIds.length === 2) {
      componentPairMap.set(makePairKey(item.componentIds[0], item.componentIds[1]), item);
    }
  }

  const standardToRadiantMap = new Map<string, string>();
  const radiantToStandardMap = new Map<string, string>();
  const stdByApiLower = new Map<string, Set19ItemFull>();
  const stdById = new Map<string, Set19ItemFull>();
  for (const s of standardItems) {
    stdByApiLower.set(s.apiName.toLowerCase(), s);
    stdById.set(s.id, s);
  }
  for (const r of radiants) {
    const baseId = r.id.replace(/^radiant_/, '');
    const baseApi = r.apiName.replace(/_?radiant$/i, '').toLowerCase();
    const match = stdById.get(baseId) ?? stdByApiLower.get(baseApi);
    if (match) {
      standardToRadiantMap.set(match.id, r.id);
      radiantToStandardMap.set(r.id, match.id);
    }
  }

  const uniqueItemBaseIds = new Set<string>([
    'thief_s_gloves',
    'sunfire_cape',
    'morellonomicon',
    'blue_buff',
    'last_whisper',
    'evenshroud',
    'ionic_spark',
    'edge_of_night',
    'quicksilver',
    'red_buff',
  ]);
  for (const it of data.items) {
    if ((it.desc ?? '').toLowerCase().includes('unique')) {
      uniqueItemBaseIds.add(it.id.replace(/^radiant_/, ''));
    }
  }

  return {
    data,
    unitsById,
    itemsById,
    traitsById,
    traitsByName,
    components,
    standardItems,
    emblems,
    artifacts,
    radiants,
    componentPairMap,
    standardToRadiantMap,
    radiantToStandardMap,
    uniqueItemBaseIds,
  };
}

export function canEquipItem(
  unit: Set19ChampionFull,
  item: Set19ItemFull,
  existingItemIds: string[],
  index: BuilderIndex,
): { ok: true } | { ok: false; reasonVi: string; reasonEn: string } {
  if (existingItemIds.length >= 3) {
    return {
      ok: false,
      reasonVi: `${unit.viName} đã đủ 3 trang bị.`,
      reasonEn: `${unit.displayName} already holds 3 items.`,
    };
  }
  const baseKey = item.id.replace(/^radiant_/, '');
  if (index.uniqueItemBaseIds.has(baseKey)) {
    const dupUnique = existingItemIds.some((iid) => iid.replace(/^radiant_/, '') === baseKey);
    if (dupUnique) {
      return {
        ok: false,
        reasonVi: `${item.viName} là trang bị Duy Nhất (Unique), không thể cầm trùng.`,
        reasonEn: `${item.name} is Unique and cannot be stacked on the same unit.`,
      };
    }
  }
  if (item.tier === 'emblem' && item.grantsTraitId) {
    const traitObj = index.traitsById.get(item.grantsTraitId);
    const hasNative = unit.traits.some((tn) => {
      const t = index.traitsByName.get(tn.toLowerCase());
      return t?.id === item.grantsTraitId;
    });
    if (hasNative) {
      return {
        ok: false,
        reasonVi: `${unit.viName} đã có sẵn tộc ${traitObj?.viName ?? item.name}, không gắn trùng Ấn.`,
        reasonEn: `${unit.displayName} already has ${traitObj?.name ?? item.name} natively.`,
      };
    }
    const alreadyHasSameEmblem = existingItemIds.some((iid) => {
      const ex = index.itemsById.get(iid);
      return ex?.grantsTraitId === item.grantsTraitId;
    });
    if (alreadyHasSameEmblem) {
      return {
        ok: false,
        reasonVi: `${unit.viName} đã cầm Ấn ${traitObj?.viName ?? item.name} rồi.`,
        reasonEn: `${unit.displayName} already holds this emblem.`,
      };
    }
  }
  return { ok: true };
}

export function computeActiveTraits(
  units: HexUnit[],
  index: BuilderIndex,
  augmentIds: string[] = [],
  augClassMap?: Map<string, ClassifiedAugment>,
): ActiveTraitStatus[] {
  const seenUnits = new Set<string>();
  const traitCounts = new Map<string, number>();
  const emblemTraitsOnBoard = new Set<string>();

  for (const hex of units) {
    const unit = index.unitsById.get(hex.unitId);
    if (!unit) continue;

    if (!seenUnits.has(unit.id)) {
      seenUnits.add(unit.id);
      for (const tn of unit.traits) {
        const t = index.traitsByName.get(tn.toLowerCase());
        if (t) {
          traitCounts.set(t.id, (traitCounts.get(t.id) ?? 0) + 1);
        }
      }
    }

    const grantedOnThisUnit = new Set<string>();
    for (const iid of hex.itemIds) {
      const item = index.itemsById.get(iid);
      if (!item?.grantsTraitId) continue;
      if (grantedOnThisUnit.has(item.grantsTraitId)) continue;
      const hasNative = unit.traits.some(
        (tn) => index.traitsByName.get(tn.toLowerCase())?.id === item.grantsTraitId,
      );
      if (hasNative) continue;
      grantedOnThisUnit.add(item.grantsTraitId);
      emblemTraitsOnBoard.add(item.grantsTraitId);
      traitCounts.set(item.grantsTraitId, (traitCounts.get(item.grantsTraitId) ?? 0) + 1);
    }
  }

  // Augment +1 Trait grants (skip if player already equipped that exact Emblem manually)
  if (augClassMap && augmentIds.length > 0) {
    const seenAugTraits = new Set<string>();
    for (const aid of augmentIds) {
      const tid = augClassMap.get(aid)?.grantsTraitId;
      if (!tid || seenAugTraits.has(tid) || emblemTraitsOnBoard.has(tid)) continue;
      seenAugTraits.add(tid);
      traitCounts.set(tid, (traitCounts.get(tid) ?? 0) + 1);
    }
  }

  const out: ActiveTraitStatus[] = [];
  for (const [tid, count] of traitCounts.entries()) {
    const trait = index.traitsById.get(tid);
    if (!trait) continue;
    const sortedBps = [...trait.breakpoints].sort((a, b) => a - b);
    const reached = sortedBps.filter((b) => count >= b).pop() ?? 0;
    const nextMin = sortedBps.find((b) => b > count) ?? null;
    const active = reached > 0;
    const deadWeight = reached > 0 && count > reached;
    const eff = trait.effects.find((e) => e.minUnits === reached) ?? trait.effects[0] ?? null;
    out.push({
      trait,
      count,
      reached,
      nextMin,
      active,
      deadWeight,
      effectTextEn: eff?.textEn ?? '',
      effectTextVi: eff?.textVi ?? '',
    });
  }

  out.sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    if (b.reached !== a.reached) return b.reached - a.reached;
    if (b.count !== a.count) return b.count - a.count;
    return a.trait.name.localeCompare(b.trait.name);
  });
  return out;
}

export function checkPositioning(units: HexUnit[], index: BuilderIndex): PositioningWarning[] {
  const warnings: PositioningWarning[] = [];
  for (const hex of units) {
    const unit = index.unitsById.get(hex.unitId);
    if (!unit) continue;
    // Safely use range + role (handles the 4 hp: null special units: sona, tibbers, locke, shyvana)
    const range = Number(unit.stats.range ?? 1);
    if (range <= 2 && hex.row === 3) {
      warnings.push({
        row: hex.row,
        col: hex.col,
        unitId: unit.id,
        kind: 'melee_back',
        msgVi: `${unit.viName} (tầm ${range}) đang ở hàng sau cùng`,
        msgEn: `${unit.displayName} (range ${range}) is in the back row`,
      });
    } else if (range >= 3 && hex.row === 0) {
      warnings.push({
        row: hex.row,
        col: hex.col,
        unitId: unit.id,
        kind: 'ranged_front',
        msgVi: `${unit.viName} (tầm ${range}) đang đứng tuyến đầu`,
        msgEn: `${unit.displayName} (range ${range}) is on the front row`,
      });
    }
  }
  return warnings;
}

export function findBreakpointClosers(
  units: HexUnit[],
  activeTraits: ActiveTraitStatus[],
  level: number,
  index: BuilderIndex,
): { closers: BreakpointCloser[]; excessTraits: ActiveTraitStatus[] } {
  const excessTraits = activeTraits.filter((t) => t.deadWeight && t.trait.category !== 'solo_artist');
  const nearTraits = activeTraits.filter(
    (t) => t.nextMin != null && t.count + 1 === t.nextMin && t.trait.category !== 'solo_artist',
  );
  if (nearTraits.length === 0) return { closers: [], excessTraits };

  const onBoard = new Set(units.map((u) => u.unitId));
  const existingTraitIds = new Set(activeTraits.map((t) => t.trait.id));
  const maxComfortCost = level <= 5 ? 3 : level <= 6 ? 4 : level <= 8 ? 5 : 7;

  // Check if any catalyst is on board (so locked targets become slightly higher priority)
  const unlockedByCatalyst = new Set<string>();
  for (const uid of onBoard) {
    const cu = index.unitsById.get(uid);
    for (const lnk of cu?.unlocksUnits ?? []) unlockedByCatalyst.add(lnk.id);
  }

  const candidates = new Map<string, BreakpointCloser>();
  for (const nt of nearTraits) {
    for (const ru of nt.trait.units) {
      if (onBoard.has(ru.id)) continue;
      const unit = index.unitsById.get(ru.id);
      if (!unit) continue;
      let rec = candidates.get(unit.id);
      if (!rec) {
        const secondaryObjs = unit.traits
          .map((tn) => index.traitsByName.get(tn.toLowerCase()))
          .filter((t): t is Set19TraitFull => Boolean(t && t.id !== nt.trait.id && existingTraitIds.has(t.id)));
        const secondary = secondaryObjs.map((t) => t.name);
        const secondaryVi = secondaryObjs.map((t) => t.viName || t.name);
        let score = 0;
        if (unit.cost <= maxComfortCost) score += 20;
        else score -= 12;
        if (!unit.unlock) score += 8;
        else if (unlockedByCatalyst.has(unit.id)) score += 6;
        score += secondary.length * 14;
        if (nt.trait.category === 'band') score += 5;
        rec = {
          unit,
          closesTraits: [],
          closesTraitsVi: [],
          secondaryTraits: secondary,
          secondaryTraitsVi: secondaryVi,
          score,
        };
        candidates.set(unit.id, rec);
      }
      if (!rec.closesTraits.includes(nt.trait.name)) {
        rec.closesTraits.push(nt.trait.name);
        rec.closesTraitsVi.push(nt.trait.viName || nt.trait.name);
        rec.score += 18;
      }
    }
  }

  const closers = Array.from(candidates.values())
    .sort((a, b) => b.score - a.score || a.unit.cost - b.unit.cost)
    .slice(0, 2);

  return { closers, excessTraits };
}

export function scanBoardUtility(units: HexUnit[], index: BuilderIndex): BoardUtilityReport {
  const sunder = new Set<string>();
  const shred = new Set<string>();
  const wound = new Set<string>();

  for (const hex of units) {
    const unit = index.unitsById.get(hex.unitId);
    if (!unit) continue;

    const ab = (unit.abilityDesc || '').toLowerCase();
    if (ab.includes('sunder')) sunder.add(unit.displayName);
    if (ab.includes('shred')) shred.add(unit.displayName);
    if (ab.includes('wound') || ab.includes('burn')) wound.add(unit.displayName);

    for (const iid of hex.itemIds) {
      const it = index.itemsById.get(iid);
      if (!it) continue;
      const baseIid = iid.replace(/^radiant_/, '');
      if ((UTILITY_FIX_ITEMS.sunder as readonly string[]).includes(baseIid)) sunder.add(it.name);
      if ((UTILITY_FIX_ITEMS.shred as readonly string[]).includes(baseIid)) shred.add(it.name);
      if ((UTILITY_FIX_ITEMS.wound as readonly string[]).includes(baseIid)) wound.add(it.name);
      const d = (it.desc || '').toLowerCase();
      if (d.includes('sunder') || d.includes('reduce armor')) sunder.add(it.name);
      if (d.includes('shred') || (d.includes('magic resist') && d.includes('reduce'))) shred.add(it.name);
      if (d.includes('wound') || d.includes('burn') || (d.includes('healing') && d.includes('reduce'))) wound.add(it.name);
    }
  }

  return {
    sunder: { active: sunder.size > 0, providers: Array.from(sunder), fixItemIds: [...UTILITY_FIX_ITEMS.sunder] },
    shred: { active: shred.size > 0, providers: Array.from(shred), fixItemIds: [...UTILITY_FIX_ITEMS.shred] },
    wound: { active: wound.size > 0, providers: Array.from(wound), fixItemIds: [...UTILITY_FIX_ITEMS.wound] },
  };
}

const FRONT_COLS = [3, 2, 4, 1, 5, 0, 6];
const BACK_COLS = [0, 6, 1, 5, 2, 4, 3];

export function findAutoHex(
  unit: Set19ChampionFull,
  units: HexUnit[],
): { row: number; col: number } | null {
  const occupied = new Set(units.map((u) => `${u.row},${u.col}`));
  const isMelee = Number(unit.stats.range ?? 1) <= 2;
  const rows = isMelee ? [0, 1, 2, 3] : [3, 2, 1, 0];
  const cols = isMelee ? FRONT_COLS : BACK_COLS;

  for (const r of rows) {
    for (const c of cols) {
      if (!occupied.has(`${r},${c}`)) {
        return { row: r, col: c };
      }
    }
  }
  return null;
}

export function encodeBoardHash(snap: BuilderSnapshot): string {
  const compact: {
    s: StageKey;
    l: number;
    u: Array<[string, number, number, string[], number]>;
    c: string[];
    a: string[];
    b?: Array<[number, string, number, string[]]>;
    g?: string[];
  } = {
    s: snap.stage,
    l: snap.level,
    u: snap.units.map((u) => [u.unitId, u.row, u.col, u.itemIds, u.star ?? 1]),
    c: snap.heldComponents,
    a: snap.augments,
  };
  if (snap.bench && snap.bench.some(Boolean)) {
    compact.b = snap.bench
      .map((slot, idx) => (slot ? ([idx, slot.unitId, slot.star ?? 1, slot.itemIds] as [number, string, number, string[]]) : null))
      .filter((x): x is [number, string, number, string[]] => x !== null);
  }
  if (snap.completedItemBag && snap.completedItemBag.length > 0) {
    compact.g = snap.completedItemBag.slice(0, 16);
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
    let bench: BuilderSnapshot['bench'] = undefined;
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
    };
  } catch {
    return null;
  }
}
