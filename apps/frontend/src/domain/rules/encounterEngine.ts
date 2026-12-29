// Pure TFT Opening Encounter metadata & rule multipliers (zero React/DOM imports).

import type { EncounterId, EncounterMeta } from '../entities/encounter';

export type { EncounterId, EncounterMeta } from '../entities/encounter';

export const ENCOUNTERS: EncounterMeta[] = [
  {
    id: 'standard',
    shortVi: 'Chuẩn',
    shortEn: 'Standard',
    nameVi: 'Trận Chuẩn',
    nameEn: 'Standard Game',
    noteVi: 'Nhịp kinh tế chuẩn, cân bằng 1 lõi Kinh tế + 2 lõi Combat.',
    noteEn: 'Standard economy curve; baseline 1 Econ + 2 Combat augments.',
    pveBonusGold: 0,
    econAugPenalty: 0,
    combatAugBoost: 0,
    spatBonus: 0,
  },
  {
    id: 'scuttle_puddle',
    shortVi: 'Tiệc Cua',
    shortEn: 'Scuttle',
    nameVi: 'Tiệc Cua (Scuttle Puddle)',
    nameEn: 'Scuttle Puddle',
    noteVi: 'Quái X-7 cho thêm ~+8g. Giảm ưu tiên lõi Kinh tế thừa, tăng Combat/Cap & Xẻng.',
    noteEn: 'X-7 PvE drops ~+8g extra. Down-weight redundant Econ augments; boost Combat/Cap & Spatula.',
    pveBonusGold: 8,
    econAugPenalty: 22,
    combatAugBoost: 14,
    spatBonus: 18,
  },
  {
    id: 'prismatic_party',
    shortVi: 'Kim Cương',
    shortEn: 'Prismatic',
    nameVi: 'Tiệc Kim Cương',
    nameEn: 'Prismatic Party',
    noteVi: 'Lobby nhiều lõi Kim Cương -> ưu tiên đội hình trần cao 5g/7g hoặc Ấn mốc lớn.',
    noteEn: 'High-variance Prismatic lobby; favor capped 5g/7g boards and trait breakpoints.',
    pveBonusGold: 0,
    econAugPenalty: 8,
    combatAugBoost: 12,
    spatBonus: 15,
  },
  {
    id: 'artifact_anvil',
    shortVi: 'Đe Tạo Tác',
    shortEn: 'Artifact',
    nameVi: 'Đe Tạo Tác',
    nameEn: 'Artifact Anvil',
    noteVi: 'Mở đầu có Tạo Tác Ornn -> xoay bài theo đúng chủ lực cầm Tạo Tác tốt nhất.',
    noteEn: 'Early Ornn Artifact shapes your carry choice and itemization line.',
    pveBonusGold: 0,
    econAugPenalty: 4,
    combatAugBoost: 8,
    spatBonus: 6,
  },
  {
    id: 'spatula_start',
    shortVi: 'Xẻng/Chảo',
    shortEn: 'Spat/Pan',
    nameVi: 'Khởi Đầu Xẻng / Chảo',
    nameEn: 'Spatula / Pan Start',
    noteVi: 'Có sẵn Xẻng/Chảo -> ưu tiên ấn mở mốc tộc hoặc tìm mảnh ghép Vương Miện.',
    noteEn: 'Guaranteed Emblem/Crown angle; prioritize breakpoint synergies.',
    pveBonusGold: 0,
    econAugPenalty: 6,
    combatAugBoost: 6,
    spatBonus: 24,
  },
  {
    id: 'three_cost_start',
    shortVi: 'Đầu 3g',
    shortEn: '3g Start',
    nameVi: 'Khởi Đầu Tướng 3g',
    nameEn: '3-Gold Start',
    noteVi: 'Đầu trận khỏe hơn -> giữ chuỗi thắng sớm và ghép đồ tempo để lăn cầu tuyết.',
    noteEn: 'Stronger Stage 2 opener; slam tempo items to protect early winstreak.',
    pveBonusGold: 0,
    econAugPenalty: 5,
    combatAugBoost: 8,
    spatBonus: 4,
  },
];

export const ENCOUNTER_MAP: Record<EncounterId, EncounterMeta> = ENCOUNTERS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<EncounterId, EncounterMeta>,
);

export function getEncounterMeta(id?: EncounterId): EncounterMeta {
  return (id && ENCOUNTER_MAP[id]) || ENCOUNTER_MAP.standard;
}
