// Pure domain evaluator for all 32 Set 19: Prismatic Tour (Patch 19.2b) Champion Unlocks.
// Zero React/DOM/network imports.

import type { ActiveTraitStatus, BenchUnit, BuilderIndex, HexUnit } from '../entities/builder';
import type { MatchState } from '../entities/match';
import type { Set19ChampionFull, UiLang } from '../entities/tft';
import type { CatalystStatusInfo, UnlockEvalReport, UnlockEvalStatus, UnlockProgressInfo } from '../entities/unlock';

function uniqueBoardUnits(units: HexUnit[], index: BuilderIndex): Array<{ unit: Set19ChampionFull; bestStar: number; items: string[] }> {
  const byId = new Map<string, { unit: Set19ChampionFull; bestStar: number; items: string[] }>();
  for (const hex of units) {
    const u = index.unitsById.get(hex.unitId);
    if (!u) continue;
    const prev = byId.get(u.id);
    if (!prev) {
      byId.set(u.id, { unit: u, bestStar: hex.star ?? 1, items: [...hex.itemIds] });
    } else {
      if ((hex.star ?? 1) > prev.bestStar) prev.bestStar = hex.star ?? 1;
      if (hex.itemIds.length > prev.items.length) prev.items = [...hex.itemIds];
    }
  }
  return Array.from(byId.values());
}

function hasTrait(u: Set19ChampionFull, names: string[]): boolean {
  return names.some((n) => u.traits.includes(n));
}

function countCompletedItems(itemIds: string[], index: BuilderIndex): number {
  let n = 0;
  for (const iid of itemIds) {
    const it = index.itemsById.get(iid);
    if (it && it.tier !== 'component') n++;
  }
  return n;
}

function countUniqueByTraits(uniq: Array<{ unit: Set19ChampionFull }>, traitNames: string[]): number {
  return uniq.filter((x) => hasTrait(x.unit, traitNames)).length;
}

function sumUniqueStarsByTraits(uniq: Array<{ unit: Set19ChampionFull; bestStar: number }>, traitNames: string[]): number {
  let sum = 0;
  for (const x of uniq) {
    if (hasTrait(x.unit, traitNames)) sum += x.bestStar;
  }
  return sum;
}

function maxItemsOnTraits(
  units: HexUnit[],
  index: BuilderIndex,
  traitNames: string[],
  completedOnly = false,
): number {
  let max = 0;
  for (const hex of units) {
    const u = index.unitsById.get(hex.unitId);
    if (!u || !hasTrait(u, traitNames)) continue;
    const count = completedOnly ? countCompletedItems(hex.itemIds, index) : hex.itemIds.length;
    if (count > max) max = count;
  }
  return max;
}

function buildReverseCatalystMap(index: BuilderIndex): Map<string, string[]> {
  const rev = new Map<string, string[]>();
  for (const c of index.data.champions) {
    for (const target of c.unlocksUnits ?? []) {
      const list = rev.get(target.id) ?? [];
      if (!list.includes(c.id)) list.push(c.id);
      rev.set(target.id, list);
    }
  }
  return rev;
}

export interface EvaluateUnlocksParams {
  units: HexUnit[];
  bench: Array<BenchUnit | null>;
  level: number;
  match: MatchState;
  activeTraits: ActiveTraitStatus[];
  unlockedUnitIds?: string[];
  index: BuilderIndex;
  lang: UiLang;
}

export function evaluateAllUnlocks(params: EvaluateUnlocksParams): UnlockEvalReport {
  const { units, bench, level, match, activeTraits, unlockedUnitIds = [], index, lang } = params;
  const manualSet = new Set(unlockedUnitIds);
  const boardIdSet = new Set(units.map((u) => u.unitId));
  const benchIdSet = new Set(bench.filter((b): b is BenchUnit => Boolean(b)).map((b) => b.unitId));
  const uniq = uniqueBoardUnits(units, index);
  const revCatalysts = buildReverseCatalystMap(index);

  const byUnitId = new Map<string, UnlockProgressInfo>();
  const activeList: UnlockProgressInfo[] = [];

  for (const unit of index.data.champions) {
    if (!unit.unlock) continue;
    const reqLevel = unit.unlock.reqLevel ?? null;
    const levelMet = reqLevel === null || level >= reqLevel;
    const isManual = manualSet.has(unit.id);
    const catalystIds = revCatalysts.get(unit.id) ?? [];
    const missingCatalystIds = catalystIds.filter((cid) => !boardIdSet.has(cid));

    let status: UnlockEvalStatus = 'locked';
    let isAutoEvaluated = true;
    let progressLabel: string | null = null;
    let progressPct = 0;

    if (isManual) {
      status = 'unlocked';
      progressPct = 100;
      progressLabel = lang === 'vi' ? 'Đã mở khóa' : 'Unlocked';
    } else {
      switch (unit.id) {
        case 'kobuko': {
          const ziggs = units.filter((u) => u.unitId === 'ziggs');
          const has2Star = ziggs.some((u) => (u.star ?? 1) >= 2);
          const hasItem = ziggs.some((u) => u.itemIds.length >= 1);
          const best = ziggs.some((u) => (u.star ?? 1) >= 2 && u.itemIds.length >= 1);
          if (best && levelMet) {
            status = 'ready';
            progressPct = 100;
            progressLabel = 'Ziggs 2★ + 1/1 ✓';
          } else if (ziggs.length > 0) {
            status = 'in_progress';
            progressPct = (has2Star ? 50 : 25) + (hasItem ? 40 : 0);
            progressLabel = `Ziggs ${has2Star ? '2★' : '1★'} · ${hasItem ? '1/1' : '0/1'}`;
          } else {
            progressLabel = 'Ziggs 0/1';
          }
          break;
        }
        case 'tibbers': {
          const annies = units.filter((u) => u.unitId === 'annie');
          const has2Star = annies.some((u) => (u.star ?? 1) >= 2);
          const hasItem = annies.some((u) => u.itemIds.length >= 1);
          const best = annies.some((u) => (u.star ?? 1) >= 2 && u.itemIds.length >= 1);
          if (best && levelMet) {
            status = 'ready';
            progressPct = 100;
            progressLabel = 'Annie 2★ + 1/1 ✓';
          } else if (annies.length > 0) {
            status = 'in_progress';
            progressPct = (has2Star ? 50 : 25) + (hasItem ? 40 : 0);
            progressLabel = `Annie ${has2Star ? '2★' : '1★'} · ${hasItem ? '1/1' : '0/1'}`;
          } else {
            progressLabel = 'Annie 0/1';
          }
          break;
        }
        case 'aphelios': {
          const hasAlune2 = units.some((u) => u.unitId === 'alune' && (u.star ?? 1) >= 2);
          const hasYone2 = units.some((u) => u.unitId === 'yone' && (u.star ?? 1) >= 2);
          const hasAny = boardIdSet.has('alune') || boardIdSet.has('yone');
          if ((hasAlune2 || hasYone2) && levelMet) {
            status = 'ready';
            progressPct = 100;
            progressLabel = hasAlune2 ? 'Alune 2★ ✓' : 'Yone 2★ ✓';
          } else if (hasAny) {
            status = 'in_progress';
            progressPct = 45;
            progressLabel = '1★/2★';
          } else {
            progressLabel = 'Alune/Yone 0/1';
          }
          break;
        }
        case 'ashe': {
          const cnt = Math.min(2, maxItemsOnTraits(units, index, ['Beach Pop'], false));
          progressPct = Math.round((cnt / 2) * 100);
          progressLabel = `${cnt}/2 ${lang === 'vi' ? 'đồ' : 'items'}`;
          if (cnt >= 2 && levelMet) status = 'ready';
          else if (cnt > 0 || countUniqueByTraits(uniq, ['Beach Pop']) > 0) status = 'in_progress';
          break;
        }
        case 'samira': {
          const cnt = Math.min(2, maxItemsOnTraits(units, index, ['Classical', 'Renegade', 'Trickshot'], false));
          progressPct = Math.round((cnt / 2) * 100);
          progressLabel = `${cnt}/2 ${lang === 'vi' ? 'đồ' : 'items'}`;
          if (cnt >= 2 && levelMet) status = 'ready';
          else if (cnt > 0 || countUniqueByTraits(uniq, ['Classical', 'Renegade', 'Trickshot']) > 0) status = 'in_progress';
          break;
        }
        case 'alistar': {
          const hasVestOnRole = units.some((hex) => {
            const u = index.unitsById.get(hex.unitId);
            if (!u) return false;
            const roleOk = /caster|marksman/i.test(u.role);
            return roleOk && hex.itemIds.includes('chain_vest');
          });
          progressPct = hasVestOnRole ? (levelMet ? 100 : 70) : levelMet ? 20 : 0;
          progressLabel = hasVestOnRole ? (levelMet ? 'Chain Vest ✓' : `Lvl ${level}/7`) : '0/1 Vest';
          if (hasVestOnRole && levelMet) status = 'ready';
          else if (hasVestOnRole) status = 'in_progress';
          break;
        }
        case 'jinx': {
          const cnt = Math.min(3, maxItemsOnTraits(units, index, ['Ionic Spark', 'Hitmaker'], true));
          progressPct = Math.min(99, Math.round((cnt / 3) * 100));
          progressLabel = `${cnt}/3 ${lang === 'vi' ? 'đồ' : 'items'}`;
          if (cnt >= 3 && levelMet) {
            status = 'ready';
            progressPct = 100;
          } else if (cnt > 0) status = 'in_progress';
          break;
        }
        case 'evelynn': {
          const cnt = countUniqueByTraits(uniq, ['K/DA', 'Renegade']);
          progressPct = Math.min(100, Math.round((cnt / 3) * 100));
          progressLabel = `${Math.min(3, cnt)}/3 K/DA·Ren`;
          if (cnt >= 3 && levelMet) status = 'ready';
          else if (cnt > 0) status = 'in_progress';
          break;
        }
        case 'alune': {
          const cnt = countUniqueByTraits(uniq, ['Heartsteel', 'Prodigy']);
          progressPct = Math.min(100, Math.round((cnt / 4) * 100));
          progressLabel = `${Math.min(4, cnt)}/4 HS·Prod`;
          if (cnt >= 4 && levelMet) status = 'ready';
          else if (cnt > 0) status = 'in_progress';
          break;
        }
        case 'kayle': {
          const cnt = countUniqueByTraits(uniq, ['Pentakill', 'Swiftstriker']);
          progressPct = Math.min(100, Math.round((cnt / 4) * 100));
          progressLabel = `${Math.min(4, cnt)}/4 PK·Swf`;
          if (cnt >= 4 && levelMet) status = 'ready';
          else if (cnt > 0) status = 'in_progress';
          break;
        }
        case 'zac': {
          const cnt = countUniqueByTraits(uniq, ['Beach Pop', 'Juggernaut']);
          progressPct = Math.min(100, Math.round((cnt / 5) * 100));
          progressLabel = `${Math.min(5, cnt)}/5 BP·Jug`;
          if (cnt >= 5 && levelMet) status = 'ready';
          else if (cnt > 0) status = 'in_progress';
          break;
        }
        case 'vayne': {
          const stars = sumUniqueStarsByTraits(uniq, ['Rock', 'Trickshot']);
          progressPct = Math.min(100, Math.round((stars / 5) * 100));
          progressLabel = `${Math.min(5, stars)}/5★`;
          if (stars >= 5 && levelMet) status = 'ready';
          else if (stars > 0) status = 'in_progress';
          break;
        }
        case 'yasuo': {
          const stars = sumUniqueStarsByTraits(uniq, ['True Damage', 'Slayer']);
          progressPct = Math.min(100, Math.round((stars / 7) * 100));
          progressLabel = `${Math.min(7, stars)}/7★`;
          if (stars >= 7 && levelMet) status = 'ready';
          else if (stars > 0) status = 'in_progress';
          break;
        }
        case 'akali_kda': {
          const stars = sumUniqueStarsByTraits(uniq, ['K/DA']);
          const tdUnlocked = manualSet.has('akali_true_damage');
          progressPct = tdUnlocked ? 0 : Math.min(100, Math.round((stars / 12) * 100));
          progressLabel = tdUnlocked
            ? (lang === 'vi' ? 'TD đã mở' : 'TD unlocked')
            : `${Math.min(12, stars)}/12★ K/DA`;
          if (!tdUnlocked && stars >= 12 && levelMet) status = 'ready';
          else if (!tdUnlocked && stars > 0) status = 'in_progress';
          break;
        }
        case 'mordekaiser': {
          const stars = sumUniqueStarsByTraits(uniq, ['Pentakill']);
          progressPct = Math.min(100, Math.round((stars / 9) * 100));
          progressLabel = `${Math.min(9, stars)}/9★ PK`;
          if (stars >= 9 && levelMet) status = 'ready';
          else if (stars > 0) status = 'in_progress';
          break;
        }
        case 'pyke': {
          const g = match.gold;
          progressPct = Math.min(100, Math.round((g / 85) * 100));
          progressLabel = `${g}/85g`;
          if (g >= 85 && levelMet) status = 'ready';
          else if (g >= 50) status = 'in_progress';
          break;
        }
        case 'vladimir': {
          const front = units.filter((u) => u.row <= 1).length;
          progressLabel = `${lang === 'vi' ? 'Hàng đầu' : 'Front'}: ${front}/1`;
          progressPct = front === 1 ? (levelMet ? 100 : 70) : 0;
          if (front === 1 && levelMet) status = 'ready';
          else if (front === 1) status = 'in_progress';
          break;
        }
        case 'rakan': {
          const s = match.streak;
          const okStreak = s >= 4 || s <= -3;
          progressLabel = s >= 0 ? `W${s}/4` : `L${Math.abs(s)}/3`;
          progressPct = okStreak ? (levelMet ? 100 : 70) : Math.min(80, Math.round((Math.abs(s) / 4) * 100));
          if (okStreak && levelMet) status = 'ready';
          else if (Math.abs(s) >= 2) status = 'in_progress';
          break;
        }
        case 'smeech': {
          const nonUniqueActive = activeTraits.filter(
            (t) => t.active && t.trait.category !== 'solo_artist' && t.trait.category !== 'system',
          ).length;
          progressPct = Math.min(100, Math.round((nonUniqueActive / 9) * 100));
          progressLabel = `${nonUniqueActive}/9 ${lang === 'vi' ? 'tộc' : 'traits'}`;
          if (nonUniqueActive >= 9 && levelMet) status = 'ready';
          else if (nonUniqueActive >= 5) status = 'in_progress';
          break;
        }
        case 'taliyah': {
          // Beach Pop hexes are in-game only -> track distinct 1..4g count as partial progress
          isAutoEvaluated = false;
          const costSet = new Set(uniq.map((x) => x.unit.cost).filter((c) => c >= 1 && c <= 4));
          progressPct = Math.round((costSet.size / 4) * 75);
          progressLabel = `${costSet.size}/4 (1-4g)`;
          if (costSet.size > 0) status = 'in_progress';
          break;
        }
        default: {
          // Combat / stacking quests resolved manually via "Đã mở khóa"
          isAutoEvaluated = false;
          const hasCatOnBoard = catalystIds.length > 0 && catalystIds.some((cid) => boardIdSet.has(cid));
          if (hasCatOnBoard) {
            status = 'in_progress';
            progressPct = 40;
            progressLabel = lang === 'vi' ? 'Đang nuôi mồi' : 'Catalyst active';
          } else if (unit.id === 'baron_nashor' && boardIdSet.has('malzahar')) {
            status = 'in_progress';
            progressPct = 40;
          } else if (reqLevel && !levelMet) {
            progressLabel = lang === 'vi' ? `Cần Cấp ${reqLevel}` : `Need Lvl ${reqLevel}`;
          } else {
            progressLabel = lang === 'vi' ? 'Theo dõi trận' : 'In-game quest';
          }
          break;
        }
      }
    }

    const info: UnlockProgressInfo = {
      unit,
      status,
      levelMet,
      reqLevel,
      isManual,
      isAutoEvaluated,
      progressLabel,
      progressPct,
      questText: unit.unlock.quest,
      questVi: unit.unlock.questVi || unit.unlock.quest,
      catalystIds,
      missingCatalystIds,
    };
    byUnitId.set(unit.id, info);

    // Active panel relevance: ONLY locked/in-progress/unlocked units & catalysts actually on Board + Bench
    const onRoster = boardIdSet.has(unit.id) || benchIdSet.has(unit.id);
    const hasCat = catalystIds.some((cid) => boardIdSet.has(cid) || benchIdSet.has(cid));
    if (onRoster || hasCat || isManual) {
      activeList.push(info);
    }
  }

  // Sort active list: ready -> in_progress -> locked -> unlocked, then cost desc
  const rank: Record<UnlockEvalStatus, number> = { ready: 0, in_progress: 1, locked: 2, unlocked: 3 };
  activeList.sort((a, b) => rank[a.status] - rank[b.status] || b.unit.cost - a.unit.cost || a.unit.name.localeCompare(b.unit.name));

  // Build catalyst lookup for the 6 catalyst champions
  const catalystsByUnitId = new Map<string, CatalystStatusInfo>();
  for (const c of index.data.champions) {
    if (!c.unlocksUnits || c.unlocksUnits.length === 0) continue;
    const targets: UnlockProgressInfo[] = [];
    for (const lnk of c.unlocksUnits) {
      const tInfo = byUnitId.get(lnk.id);
      if (tInfo) targets.push(tInfo);
    }
    if (targets.length > 0) {
      catalystsByUnitId.set(c.id, {
        unitId: c.id,
        targets,
        hasLockedTarget: targets.some((t) => t.status === 'locked' || t.status === 'in_progress'),
      });
    }
  }

  const badgeCount = activeList.filter((x) => {
    const onRoster = boardIdSet.has(x.unit.id) || benchIdSet.has(x.unit.id);
    const hasCat = x.catalystIds.some((cid) => boardIdSet.has(cid) || benchIdSet.has(cid));
    return (onRoster || hasCat) && (x.status === 'locked' || x.status === 'in_progress');
  }).length;

  return {
    byUnitId,
    activeList,
    catalystsByUnitId,
    badgeCount,
  };
}
