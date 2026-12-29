// 6 one-click tactical positioning presets + enemy counter-positioning coach.
// Safely handles the 4 hp: null special units (sona, tibbers, locke, shyvana) using range/role/star/items.

import type { UiLang } from '../entities/tft';
import type { BuilderIndex, HexUnit } from './boardRules';

export type PositioningPresetId =
  | 'standard'
  | 'mirror'
  | 'solo_tank'
  | 'anti_aoe'
  | 'anti_dive'
  | 'same_side';

export type EnemyThreatId =
  | 'enemy_left'
  | 'enemy_right'
  | 'enemy_aoe'
  | 'enemy_dive'
  | 'enemy_supertank'
  | 'enemy_baron';

export interface CounterPlan {
  presetId: PositioningPresetId;
  summaryVi: string;
  summaryEn: string;
  counterItemId: string;
  nextUnits: HexUnit[];
}

export const POSITIONING_PRESETS: Array<{ id: PositioningPresetId; en: string; vi: string }> = [
  { id: 'standard', en: 'Standard', vi: 'Chuẩn' },
  { id: 'mirror', en: 'Mirror', vi: 'Đảo Cánh' },
  { id: 'solo_tank', en: 'Solo Tank', vi: 'Đơn Tank' },
  { id: 'anti_aoe', en: 'Anti-AoE', vi: 'Chống AoE' },
  { id: 'anti_dive', en: 'Anti-Dive', vi: 'Chống Đột Kích' },
  { id: 'same_side', en: 'Same Side', vi: 'Ép 1 Cánh' },
];

export const ENEMY_THREAT_CHIPS: Array<{ id: EnemyThreatId; en: string; vi: string }> = [
  { id: 'enemy_left', en: 'Enemy Left', vi: 'Địch trái' },
  { id: 'enemy_right', en: 'Enemy Right', vi: 'Địch phải' },
  { id: 'enemy_aoe', en: 'Heavy AoE', vi: 'Địch AoE' },
  { id: 'enemy_dive', en: 'Dive/Assassin', vi: 'Đột kích' },
  { id: 'enemy_supertank', en: 'Supertank', vi: 'Siêu tank' },
  { id: 'enemy_baron', en: 'Baron 7g', vi: 'Baron 7g' },
];

function tankScore(hex: HexUnit, index: BuilderIndex): number {
  const u = index.unitsById.get(hex.unitId);
  if (!u) return 0;
  let score = u.cardRole === 'tank' ? 40 : Number(u.stats.range ?? 1) <= 2 ? 20 : 0;
  score += (hex.star ?? 1) * 12;
  score += u.cost * 3;
  for (const iid of hex.itemIds) {
    if (index.itemsById.get(iid)?.category === 'Tank') score += 15;
  }
  return score;
}

function carryScore(hex: HexUnit, index: BuilderIndex): number {
  const u = index.unitsById.get(hex.unitId);
  if (!u) return 0;
  let score = Number(u.stats.range ?? 1) >= 3 ? 35 : 0;
  if (u.cardRole === 'carry') score += 20;
  score += (hex.star ?? 1) * 10 + u.cost * 4 + hex.itemIds.length * 10;
  return score;
}

function placeWithoutCollision(
  orderedUnits: HexUnit[],
  coords: Array<[number, number]>,
): HexUnit[] {
  const used = new Set<string>();
  const allFallback: Array<[number, number]> = [];
  for (let r = 0; r <= 3; r++) {
    for (let c = 0; c <= 6; c++) allFallback.push([r, c]);
  }
  const pool = [...coords, ...allFallback];
  const out: HexUnit[] = [];

  for (const u of orderedUnits) {
    let placed = false;
    for (const [r, c] of pool) {
      const k = `${r},${c}`;
      if (!used.has(k)) {
        used.add(k);
        out.push({ ...u, row: r, col: c });
        placed = true;
        break;
      }
    }
    if (!placed) out.push({ ...u });
  }
  return out;
}

export function applyPositioningPreset(
  preset: PositioningPresetId,
  units: HexUnit[],
  index: BuilderIndex,
): HexUnit[] {
  if (units.length === 0) return [];

  if (preset === 'mirror') {
    return placeWithoutCollision(
      units,
      [],
    ).length >= 0
      ? units.map((u) => ({ ...u, col: 6 - Math.max(0, Math.min(6, u.col)) }))
      : units;
  }

  const front = units
    .filter((u) => Number(index.unitsById.get(u.unitId)?.stats.range ?? 1) <= 2)
    .sort((a, b) => tankScore(b, index) - tankScore(a, index));
  const back = units
    .filter((u) => Number(index.unitsById.get(u.unitId)?.stats.range ?? 1) >= 3)
    .sort((a, b) => carryScore(b, index) - carryScore(a, index));

  if (preset === 'standard') {
    const f = placeWithoutCollision(front, [[0, 3], [0, 2], [0, 4], [0, 1], [0, 5], [0, 0], [0, 6], [1, 3], [1, 2], [1, 4]]);
    const b = placeWithoutCollision(back, [[3, 0], [3, 6], [3, 1], [3, 5], [3, 2], [3, 4], [3, 3], [2, 0], [2, 6]]);
    return [...f, ...b];
  }

  if (preset === 'solo_tank') {
    const main = front.slice(0, 1);
    const restFront = front.slice(1);
    const f = placeWithoutCollision(main, [[0, 3]]);
    const r = placeWithoutCollision(restFront, [[1, 1], [1, 5], [1, 2], [1, 4], [1, 0], [1, 6], [2, 2], [2, 4]]);
    const b = placeWithoutCollision(back, [[3, 0], [3, 6], [3, 1], [3, 5], [3, 2], [3, 4], [3, 3]]);
    return resolveAnyOverlap([...f, ...r, ...b]);
  }

  if (preset === 'anti_aoe') {
    const f = placeWithoutCollision(front, [[0, 0], [0, 6], [0, 2], [0, 4], [1, 1], [1, 5], [0, 3]]);
    const b = placeWithoutCollision(back, [[3, 0], [3, 6], [2, 1], [2, 5], [3, 3], [2, 3], [3, 2], [3, 4]]);
    return resolveAnyOverlap([...f, ...b]);
  }

  if (preset === 'anti_dive') {
    // Pocket the main carry in Row 3 corner with 1-2 guard units wrapping Row 2
    const mainCarry = back.slice(0, 1);
    const otherBack = back.slice(1);
    const guards = front.slice(-1);
    const mainFront = front.slice(0, Math.max(0, front.length - 1));
    const ordered = [
      ...mainCarry,
      ...guards,
      ...mainFront,
      ...otherBack,
    ];
    const coords: Array<[number, number]> = [
      [3, 0], // main carry pocket
      [2, 0], // back corner guard
      [0, 2], [0, 3], [0, 4], [0, 1], [0, 5], [1, 1],
      [3, 1], [3, 6], [3, 5], [2, 1], [2, 6],
    ];
    return placeWithoutCollision(ordered, coords);
  }

  // same_side: collapse team onto left flank to focus down one enemy corner
  const f = placeWithoutCollision(front, [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [0, 3]]);
  const b = placeWithoutCollision(back, [[3, 0], [3, 1], [2, 0], [3, 2], [2, 1], [2, 2], [3, 3]]);
  return resolveAnyOverlap([...f, ...b]);
}

function resolveAnyOverlap(units: HexUnit[]): HexUnit[] {
  const used = new Set<string>();
  const out: HexUnit[] = [];
  for (const u of units) {
    let r = u.row;
    let c = u.col;
    if (used.has(`${r},${c}`)) {
      outer: for (let rr = 0; rr <= 3; rr++) {
        for (let cc = 0; cc <= 6; cc++) {
          if (!used.has(`${rr},${cc}`)) {
            r = rr;
            c = cc;
            break outer;
          }
        }
      }
    }
    used.add(`${r},${c}`);
    out.push({ ...u, row: r, col: c });
  }
  return out;
}

export function planCounterPositioning(
  threatOrText: string,
  units: HexUnit[],
  index: BuilderIndex,
  _lang: UiLang,
): CounterPlan {
  const low = threatOrText.toLowerCase();

  let presetId: PositioningPresetId = 'standard';
  let counterItemId = 'last_whisper';
  let summaryVi = 'Đẩy dàn chắn về trung tâm, đặt carry góc an toàn chéo cánh carry địch.';
  let summaryEn = 'Center frontline and tuck main carry in the safe diagonal corner.';

  if (low.includes('enemy_left') || /bên trái|cánh trái|left side/.test(low)) {
    presetId = 'same_side';
    counterItemId = 'evenshroud';
    summaryVi = 'Địch mạnh cánh trái: ép đội hình cùng cánh trái để dồn sát thương sớm hoặc dùng Đảo Cánh né thẳng mặt.';
    summaryEn = 'Enemy strong left: stack left flank to burst through, or Mirror to dodge main DPS.';
  } else if (low.includes('enemy_right') || /bên phải|cánh phải|right side/.test(low)) {
    presetId = 'mirror';
    counterItemId = 'evenshroud';
    summaryVi = 'Địch mạnh cánh phải: đảo cánh carry sang góc trái (cột 0) và giữ tank chính đối diện mũi đánh địch.';
    summaryEn = 'Enemy strong right: mirror carry to left corner (col 0) with main tank soaking right side.';
  } else if (low.includes('enemy_aoe') || /aoe|diện rộng|phép rộng|lux|malzahar|ahri/.test(low)) {
    presetId = 'anti_aoe';
    counterItemId = 'dragon_s_claw';
    summaryVi = 'Địch dồn AoE: tản rộng 2 cánh né cụm chiêu, ưu tiên Vuốt Rồng / Mũ Thích Nghi cho dàn chắn.';
    summaryEn = 'Enemy AoE threat: spread units across both flanks; prioritize Dragon\'s Claw / Adaptive Helm.';
  } else if (low.includes('enemy_dive') || /đột kích|sát thủ|akali|smeech|dive|assassin/.test(low)) {
    presetId = 'anti_dive';
    counterItemId = 'edge_of_night';
    summaryVi = 'Địch đột kích/sát thủ: bo góc carry ở Hàng 3 cột 0 kèm 1 đấu sĩ bọc Hàng 2 cột 0, cân nhắc Áo Choàng Bóng Tối.';
    summaryEn = 'Enemy dive/assassin: pocket carry at r3c0 with a row-2 guard; consider Edge of Night.';
  } else if (low.includes('enemy_supertank') || /siêu tank|trâu|hồi máu|mundo|alistar|tank/.test(low)) {
    presetId = 'solo_tank';
    counterItemId = 'sunfire_cape';
    summaryVi = 'Địch siêu tank hồi máu: ưu tiên Vết Thương Sâu (Áo Choàng Lửa/Quỷ Thư) + Giảm Giáp/Kháng sớm.';
    summaryEn = 'Enemy supertank: rush Wound (Sunfire/Morello) + Sunder/Shred immediately.';
  } else if (low.includes('enemy_baron') || /baron|7g|7-cost|hất tung/.test(low)) {
    presetId = 'anti_aoe';
    counterItemId = 'quicksilver';
    summaryVi = 'Gặp Baron 7g: tản rộng đội hình né hất tung toàn sân và ưu tiên Áo Choàng Thủy Ngân / Diệt Khổng Lồ.';
    summaryEn = 'Vs Baron 7g: spread to minimize orchestra knockup; prioritize Quicksilver / Giant Slayer.';
  }

  return {
    presetId,
    summaryVi,
    summaryEn,
    counterItemId,
    nextUnits: applyPositioningPreset(presetId, units, index),
  };
}
