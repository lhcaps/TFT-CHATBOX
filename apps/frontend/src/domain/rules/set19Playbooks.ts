// 10 verified Set 19 (Patch 19.2b) Stage 2-5 playbooks + 94-unit opener bridge matcher.
// Every unitId, itemId, and traitId is verified against apps/frontend/public/data/set19_full_demo.json.

import type { Set19ChampionFull } from '../entities/tft';
import { makePairKey, type BuilderIndex, type HexUnit, type StageKey } from './boardRules';

export interface PlaybookUnitSlot {
  unitId: string;
  row: number;
  col: number;
  star?: 1 | 2 | 3;
  isCarry?: boolean;
  items?: string[];
}

export interface PlaybookStage {
  levelTarget: string;
  planEn: string;
  planVi: string;
  units: PlaybookUnitSlot[];
}

export interface Set19Playbook {
  id: string;
  nameEn: string;
  nameVi: string;
  tier: 'S' | 'A' | 'B';
  carryId: string;
  coreTraits: string[];
  coreItemIds: string[];
  stages: Record<StageKey, PlaybookStage>;
}

export interface MatchedPlaybook {
  playbook: Set19Playbook;
  matchPct: number;
  overlapUnits: string[];
  holderNoteVi: string | null;
  holderNoteEn: string | null;
}

export function getRecommendedItemsForUnit(unit: Set19ChampionFull): string[] {
  const r = unit.role.toLowerCase();
  if (r === 'aptank') return ['warmog_s_armor', 'sunfire_cape', 'gargoyle_stoneplate'];
  if (r === 'adtank') return ['warmog_s_armor', 'evenshroud', 'steadfast_heart'];
  if (r === 'apcarry' || r === 'apcaster') return ['adaptive_helm', 'jeweled_gauntlet', 'nashor_s_tooth'];
  if (r === 'adcarry') return ['guinsoo_s_rageblade', 'last_whisper', 'infinity_edge'];
  if (r === 'adcaster') return ['spear_of_shojin', 'infinity_edge', 'last_whisper'];
  if (r === 'adfighter' || r === 'adreaper') return ['bloodthirster', 'titan_s_resolve', 'sterak_s_gage'];
  if (r === 'apfighter' || r === 'apreaper') return ['bloodthirster', 'jeweled_gauntlet', 'crownguard'];
  return ['spear_of_shojin', 'adaptive_helm', 'morellonomicon'];
}

export const SET19_PLAYBOOKS: Set19Playbook[] = [
  {
    id: 'ionic_spark_jinx',
    nameEn: 'Ionic Spark Jinx & Annie',
    nameVi: 'Ionic Spark Jinx & Annie',
    tier: 'S',
    carryId: 'jinx',
    coreTraits: ['ionic_spark', 'frontman', 'bodyguard'],
    coreItemIds: ['guinsoo_s_rageblade', 'infinity_edge', 'kraken_s_fury', 'gargoyle_stoneplate'],
    stages: {
      stage2: {
        levelTarget: 'Lvl 4 @ 2-1',
        planEn: 'Hold AD items on Yunara, tank on Elise. Upgrade Annie 2 with 1 item to unlock Tibbers.',
        planVi: 'Giữ đồ AD cho Yunara, tank cho Elise. Lên Annie 2 cầm 1 đồ để mở khóa Tibbers.',
        units: [
          { unitId: 'elise', row: 0, col: 3, items: ['warmog_s_armor'] },
          { unitId: 'annie', row: 0, col: 2 },
          { unitId: 'yunara', row: 3, col: 0, isCarry: true, items: ['guinsoo_s_rageblade'] },
          { unitId: 'lux', row: 3, col: 6 },
        ],
      },
      stage3: {
        levelTarget: 'Lvl 6 @ 3-2',
        planEn: 'Keep Ionic Spark 3/5 active; prep 3 completed items for Jinx unlock at Level 7.',
        planVi: 'Giữ mốc Ionic Spark 3/5; chuẩn bị đủ 3 đồ lớn để mở khóa Jinx ngay khi lên Cấp 7.',
        units: [
          { unitId: 'elise', row: 0, col: 2, items: ['warmog_s_armor'] },
          { unitId: 'annie', row: 0, col: 3, items: ['sunfire_cape'] },
          { unitId: 'tibbers', row: 0, col: 4 },
          { unitId: 'yunara', row: 3, col: 0, isCarry: true, items: ['guinsoo_s_rageblade', 'last_whisper'] },
          { unitId: 'lux', row: 3, col: 6 },
          { unitId: 'senna', row: 3, col: 5 },
        ],
      },
      stage4: {
        levelTarget: 'Lvl 8 @ 4-2',
        planEn: 'Transfer Yunara items to Jinx (Lv7 unlock). Pivot off Annie carry post-19.2b shield nerf.',
        planVi: 'Chuyển đồ từ Yunara sang Jinx (mở Cấp 7). Đừng ép Annie 3 sau nerf giáp 19.2b.',
        units: [
          { unitId: 'shyvana', row: 0, col: 3, items: ['warmog_s_armor', 'evenshroud'] },
          { unitId: 'tibbers', row: 0, col: 2 },
          { unitId: 'annie', row: 0, col: 4 },
          { unitId: 'elise', row: 0, col: 1 },
          { unitId: 'yunara', row: 3, col: 6 },
          { unitId: 'lux', row: 3, col: 5 },
          { unitId: 'aurora', row: 3, col: 1 },
          { unitId: 'jinx', row: 3, col: 0, isCarry: true, items: ['guinsoo_s_rageblade', 'infinity_edge', 'kraken_s_fury'] },
        ],
      },
      stage5: {
        levelTarget: 'Lvl 9 @ 5-1',
        planEn: 'Cap with Gwen (250 Ionic Spark cheers) and keep Shyvana/Tibbers guarding Jinx corner.',
        planVi: 'Cap thêm Gwen (250 lượt cổ vũ Ionic Spark), giữ Shyvana/Tibbers chắn góc cho Jinx.',
        units: [
          { unitId: 'shyvana', row: 0, col: 3, items: ['warmog_s_armor', 'evenshroud'] },
          { unitId: 'tibbers', row: 0, col: 2 },
          { unitId: 'elise', row: 0, col: 4 },
          { unitId: 'gwen', row: 1, col: 3, items: ['bloodthirster', 'jeweled_gauntlet'] },
          { unitId: 'annie', row: 0, col: 1 },
          { unitId: 'yunara', row: 3, col: 6 },
          { unitId: 'lux', row: 3, col: 5 },
          { unitId: 'aurora', row: 3, col: 1 },
          { unitId: 'jinx', row: 3, col: 0, isCarry: true, items: ['guinsoo_s_rageblade', 'infinity_edge', 'kraken_s_fury'] },
        ],
      },
    },
  },
  {
    id: 'kda_akali_ahri',
    nameEn: 'K/DA Akali & Ahri',
    nameVi: 'K/DA Akali & Ahri',
    tier: 'S',
    carryId: 'akali_kda',
    coreTraits: ['k_da', 'bodyguard'],
    coreItemIds: ['bloodthirster', 'jeweled_gauntlet', 'spear_of_shojin', 'striker_s_flail'],
    stages: {
      stage2: {
        levelTarget: 'Lvl 4 @ 2-1',
        planEn: 'Open 3 K/DA with Lillia, Gragas, Neeko. Unlock Evelynn by fielding 3 unique K/DA.',
        planVi: 'Mở 3 K/DA với Lillia, Gragas, Neeko. Đủ 3 K/DA độc nhất là tự mở Evelynn.',
        units: [
          { unitId: 'lillia', row: 0, col: 2, items: ['warmog_s_armor'] },
          { unitId: 'gragas', row: 0, col: 4 },
          { unitId: 'neeko', row: 3, col: 0, items: ['adaptive_helm'] },
          { unitId: 'kai_sa', row: 3, col: 6, isCarry: true },
        ],
      },
      stage3: {
        levelTarget: 'Lvl 6 @ 3-2',
        planEn: 'Count toward 12 unique K/DA stars; avoid crossing 320 True Damage Bling.',
        planVi: 'Đẩy đủ 12 cấp sao K/DA độc nhất; tránh vượt 320 Bling True Damage kẻo khóa Akali K/DA.',
        units: [
          { unitId: 'lillia', row: 0, col: 2 },
          { unitId: 'gragas', row: 0, col: 4 },
          { unitId: 'evelynn', row: 0, col: 3, items: ['bloodthirster'] },
          { unitId: 'neeko', row: 3, col: 0 },
          { unitId: 'kai_sa', row: 3, col: 6, isCarry: true, items: ['infinity_edge'] },
          { unitId: 'lux', row: 3, col: 5 },
        ],
      },
      stage4: {
        levelTarget: 'Lvl 8 @ 4-2',
        planEn: 'Hold >30g at 4-2; unlock K/DA Akali before 4-5. Ahri holds AP/mana items.',
        planVi: 'Giữ >30g ở 4-2, mở Akali (K/DA) trước 4-5. Chuyển đồ phép/năng lượng cho Ahri.',
        units: [
          { unitId: 'leona', row: 0, col: 3, items: ['warmog_s_armor', 'gargoyle_stoneplate'] },
          { unitId: 'lillia', row: 0, col: 2 },
          { unitId: 'gragas', row: 0, col: 4 },
          { unitId: 'evelynn', row: 0, col: 1 },
          { unitId: 'akali_kda', row: 0, col: 5, isCarry: true, items: ['bloodthirster', 'infinity_edge'] },
          { unitId: 'neeko', row: 3, col: 0 },
          { unitId: 'kai_sa', row: 3, col: 6 },
          { unitId: 'ahri', row: 3, col: 5, items: ['jeweled_gauntlet', 'spear_of_shojin', 'striker_s_flail'] },
        ],
      },
      stage5: {
        levelTarget: 'Lvl 9 @ 5-1',
        planEn: 'Add 5-cost flex or push 21 K/DA star levels if holding K/DA Prismatic Tour.',
        planVi: 'Kẹp thêm tướng 5-tiền hoặc hướng 21 cấp sao K/DA nếu cầm lõi Prismatic Tour.',
        units: [
          { unitId: 'leona', row: 0, col: 3, items: ['warmog_s_armor', 'gargoyle_stoneplate'] },
          { unitId: 'lillia', row: 0, col: 2 },
          { unitId: 'gragas', row: 0, col: 4 },
          { unitId: 'evelynn', row: 0, col: 1 },
          { unitId: 'akali_kda', row: 0, col: 5, isCarry: true, items: ['bloodthirster', 'infinity_edge', 'titan_s_resolve'] },
          { unitId: 'dr_mundo', row: 0, col: 6 },
          { unitId: 'neeko', row: 3, col: 0 },
          { unitId: 'kai_sa', row: 3, col: 6 },
          { unitId: 'ahri', row: 3, col: 5, items: ['jeweled_gauntlet', 'spear_of_shojin', 'striker_s_flail'] },
        ],
      },
    },
  },
  {
    id: 'malzahar_baron',
    nameEn: 'Malzahar -> Baron Nashor',
    nameVi: 'Malzahar -> Baron Nashor',
    tier: 'S',
    carryId: 'baron_nashor',
    coreTraits: ['composer', 'prodigy', 'one_monster_band'],
    coreItemIds: ['adaptive_helm', 'jeweled_gauntlet', 'nashor_s_tooth', 'warmog_s_armor'],
    stages: {
      stage2: {
        levelTarget: 'Lvl 4 @ 2-1',
        planEn: 'Elise + Lillia frontline while Lux/Neeko hold AP mana items for Malzahar.',
        planVi: 'Elise + Lillia giữ hàng trước, Lux/Neeko cầm tạm đồ AP/Mana chờ Malzahar.',
        units: [
          { unitId: 'elise', row: 0, col: 3, items: ['warmog_s_armor'] },
          { unitId: 'lillia', row: 0, col: 2 },
          { unitId: 'neeko', row: 3, col: 0 },
          { unitId: 'lux', row: 3, col: 6, isCarry: true, items: ['adaptive_helm'] },
        ],
      },
      stage3: {
        levelTarget: 'Lvl 6 @ 3-2',
        planEn: 'Slam AP/Mana on Malzahar immediately; buy every Mystical Instrument in shop.',
        planVi: 'Ghép ngay AP/Mana cho Malzahar; mua sạch mọi Nhạc Cụ Huyền Bí xuất hiện trong shop.',
        units: [
          { unitId: 'elise', row: 0, col: 2, items: ['warmog_s_armor'] },
          { unitId: 'ekko', row: 0, col: 3 },
          { unitId: 'neeko', row: 3, col: 0 },
          { unitId: 'lux', row: 3, col: 5 },
          { unitId: 'malzahar', row: 3, col: 6, isCarry: true, items: ['adaptive_helm', 'nashor_s_tooth'] },
          { unitId: 'lillia', row: 0, col: 4 },
        ],
      },
      stage4: {
        levelTarget: 'Lvl 8 @ 4-2',
        planEn: 'Keep Malzahar casting to finish 60,000 dmg; drop Chain Vest on caster at Lv7 for Alistar.',
        planVi: 'Bảo kê Malzahar đủ 60.000 sát thương; gắn Giáp Lưới lên tướng phép ở Cấp 7 để mở Alistar.',
        units: [
          { unitId: 'dr_mundo', row: 0, col: 3, items: ['warmog_s_armor', 'sunfire_cape'] },
          { unitId: 'alistar', row: 0, col: 2 },
          { unitId: 'leona', row: 0, col: 4 },
          { unitId: 'ekko', row: 0, col: 1 },
          { unitId: 'neeko', row: 3, col: 0 },
          { unitId: 'lux', row: 3, col: 5 },
          { unitId: 'malzahar', row: 3, col: 6, isCarry: true, items: ['adaptive_helm', 'jeweled_gauntlet', 'nashor_s_tooth'] },
          { unitId: 'alune', row: 3, col: 1 },
        ],
      },
      stage5: {
        levelTarget: 'Lvl 9 @ 5-1',
        planEn: 'Baron Nashor takes 2 slots. Pair with Dr. Mundo/Alistar/Leona frontline.',
        planVi: 'Baron Nashor chiếm 2 ô đội hình; giữ dàn chắn Dr. Mundo/Alistar/Leona phía trước.',
        units: [
          { unitId: 'dr_mundo', row: 0, col: 2, items: ['warmog_s_armor', 'sunfire_cape'] },
          { unitId: 'alistar', row: 0, col: 4 },
          { unitId: 'leona', row: 0, col: 3 },
          { unitId: 'baron_nashor', row: 1, col: 3, isCarry: true, items: ['adaptive_helm', 'jeweled_gauntlet', 'nashor_s_tooth'] },
          { unitId: 'neeko', row: 3, col: 0 },
          { unitId: 'lux', row: 3, col: 5 },
          { unitId: 'malzahar', row: 3, col: 6 },
        ],
      },
    },
  },
  {
    id: 'true_damage_smeech',
    nameEn: 'True Damage -> Smeech',
    nameVi: 'True Damage -> Smeech',
    tier: 'A',
    carryId: 'smeech',
    coreTraits: ['true_damage', 'slayer', 'jazz'],
    coreItemIds: ['bloodthirster', 'titan_s_resolve', 'steadfast_heart', 'last_whisper'],
    stages: {
      stage2: {
        levelTarget: 'Lvl 4 @ 2-1',
        planEn: 'Open True Damage early to farm Bling toward 320. Qiyana holds bruiser items.',
        planVi: 'Mở True Damage sớm tích Bling hướng 320. Qiyana cầm tạm đồ đấu sĩ.',
        units: [
          { unitId: 'kennen', row: 0, col: 2, items: ['steadfast_heart'] },
          { unitId: 'qiyana', row: 0, col: 4, isCarry: true, items: ['bloodthirster'] },
          { unitId: 'senna', row: 3, col: 0 },
          { unitId: 'katarina', row: 0, col: 3 },
        ],
      },
      stage3: {
        levelTarget: 'Lvl 6 @ 3-2',
        planEn: 'Hit 7 unique True Damage/Slayer stars at Level 7 to unlock Yasuo.',
        planVi: 'Đẩy đủ 7 cấp sao True Damage/Slayer độc nhất ở Cấp 7 để mở Yasuo.',
        units: [
          { unitId: 'kennen', row: 0, col: 2 },
          { unitId: 'ekko', row: 0, col: 3, items: ['steadfast_heart'] },
          { unitId: 'qiyana', row: 0, col: 4, items: ['bloodthirster'] },
          { unitId: 'senna', row: 3, col: 0, isCarry: true, items: ['last_whisper'] },
          { unitId: 'lucian', row: 3, col: 6 },
          { unitId: 'katarina', row: 0, col: 1 },
        ],
      },
      stage4: {
        levelTarget: 'Lvl 8 @ 4-2',
        planEn: 'Complete 320 Bling for True Damage Akali; Yasuo holds fighter trio.',
        planVi: 'Chốt 320 Bling mở Akali (True Damage); Yasuo giữ bộ 3 đồ đấu sĩ.',
        units: [
          { unitId: 'ekko', row: 0, col: 3, items: ['steadfast_heart', 'evenshroud'] },
          { unitId: 'kennen', row: 0, col: 2 },
          { unitId: 'yasuo', row: 0, col: 4, isCarry: true, items: ['bloodthirster', 'titan_s_resolve'] },
          { unitId: 'akali_true_damage', row: 0, col: 5 },
          { unitId: 'qiyana', row: 0, col: 1 },
          { unitId: 'senna', row: 3, col: 0, items: ['last_whisper'] },
          { unitId: 'lucian', row: 3, col: 6 },
          { unitId: 'bard', row: 3, col: 5 },
        ],
      },
      stage5: {
        levelTarget: 'Lvl 9 @ 5-1',
        planEn: 'Activate 9 non-unique traits simultaneously at Lv9 to unlock Smeech (buffed 19.2).',
        planVi: 'Kích cùng lúc 9 tộc/hệ không độc nhất ở Cấp 9 để mở Smeech (buff ở 19.2).',
        units: [
          { unitId: 'ekko', row: 0, col: 2, items: ['steadfast_heart', 'evenshroud'] },
          { unitId: 'galio', row: 0, col: 3 },
          { unitId: 'kennen', row: 0, col: 1 },
          { unitId: 'yasuo', row: 0, col: 4 },
          { unitId: 'akali_true_damage', row: 0, col: 5 },
          { unitId: 'smeech', row: 0, col: 6, isCarry: true, items: ['bloodthirster', 'titan_s_resolve', 'steadfast_heart'] },
          { unitId: 'senna', row: 3, col: 0 },
          { unitId: 'bard', row: 3, col: 6 },
          { unitId: 'qiyana', row: 1, col: 1 },
        ],
      },
    },
  },
  {
    id: 'pentakill_mordekaiser',
    nameEn: 'Pentakill Kayle & Mordekaiser',
    nameVi: 'Pentakill Kayle & Mordekaiser',
    tier: 'A',
    carryId: 'mordekaiser',
    coreTraits: ['pentakill', 'juggernaut', 'slayer'],
    coreItemIds: ['edge_of_night', 'guinsoo_s_rageblade', 'quicksilver', 'warmog_s_armor'],
    stages: {
      stage2: {
        levelTarget: 'Lvl 4 @ 2-1',
        planEn: 'Open Pentakill 3 with Olaf, Gnar, Karthus. Gnar holds early attack speed.',
        planVi: 'Mở 3 Pentakill với Olaf, Gnar, Karthus. Gnar giữ tốc đánh đầu trận.',
        units: [
          { unitId: 'olaf', row: 0, col: 3, items: ['warmog_s_armor'] },
          { unitId: 'katarina', row: 0, col: 2 },
          { unitId: 'gnar', row: 3, col: 0, isCarry: true, items: ['guinsoo_s_rageblade'] },
          { unitId: 'karthus', row: 3, col: 6 },
        ],
      },
      stage3: {
        levelTarget: 'Lvl 6 @ 3-2',
        planEn: 'Prep 4 unique Pentakill/Swiftstriker units to unlock Kayle on Level 7.',
        planVi: 'Xếp sẵn 4 Pentakill/Swiftstriker độc nhất để mở Kayle ngay khi lên Cấp 7.',
        units: [
          { unitId: 'olaf', row: 0, col: 2, items: ['warmog_s_armor'] },
          { unitId: 'viego', row: 0, col: 4, items: ['bloodthirster'] },
          { unitId: 'swain', row: 0, col: 3 },
          { unitId: 'gnar', row: 3, col: 0 },
          { unitId: 'karthus', row: 3, col: 6, isCarry: true },
          { unitId: 'jax', row: 0, col: 1 },
        ],
      },
      stage4: {
        levelTarget: 'Lvl 8 @ 4-2',
        planEn: 'Reach 9 unique Pentakill stars in combat to unlock Mordekaiser.',
        planVi: 'Đẩy đủ 9 cấp sao Pentakill độc nhất trong giao tranh để mở Mordekaiser.',
        units: [
          { unitId: 'yorick', row: 0, col: 3, items: ['warmog_s_armor', 'evenshroud'] },
          { unitId: 'olaf', row: 0, col: 2 },
          { unitId: 'viego', row: 0, col: 4 },
          { unitId: 'mordekaiser', row: 0, col: 5, isCarry: true, items: ['bloodthirster', 'jeweled_gauntlet'] },
          { unitId: 'gnar', row: 3, col: 0 },
          { unitId: 'karthus', row: 3, col: 6 },
          { unitId: 'kayle', row: 3, col: 5, items: ['guinsoo_s_rageblade'] },
          { unitId: 'garen', row: 0, col: 1 },
        ],
      },
      stage5: {
        levelTarget: 'Lvl 9 @ 5-1',
        planEn: 'Add Vi or Dr. Mundo frontline; keep Mordekaiser shielded from focus fire.',
        planVi: 'Kẹp thêm Vi hoặc Dr. Mundo tuyến đầu; xếp Mordekaiser né sát thương dồn.',
        units: [
          { unitId: 'yorick', row: 0, col: 3, items: ['warmog_s_armor', 'evenshroud'] },
          { unitId: 'vi', row: 0, col: 2 },
          { unitId: 'olaf', row: 0, col: 1 },
          { unitId: 'viego', row: 0, col: 4 },
          { unitId: 'mordekaiser', row: 0, col: 5, isCarry: true, items: ['edge_of_night', 'guinsoo_s_rageblade', 'quicksilver'] },
          { unitId: 'gnar', row: 3, col: 0 },
          { unitId: 'karthus', row: 3, col: 6 },
          { unitId: 'kayle', row: 3, col: 5, items: ['guinsoo_s_rageblade'] },
          { unitId: 'dr_mundo', row: 0, col: 6 },
        ],
      },
    },
  },
  {
    id: 'heartsteel_aphelios',
    nameEn: 'Heartsteel Aphelios & Yone',
    nameVi: 'Heartsteel Aphelios & Yone',
    tier: 'A',
    carryId: 'aphelios',
    coreTraits: ['heartsteel', 'slayer', 'prodigy'],
    coreItemIds: ['guinsoo_s_rageblade', 'infinity_edge', 'kraken_s_fury', 'bloodthirster'],
    stages: {
      stage2: {
        levelTarget: 'Lvl 4 @ 2-1',
        planEn: 'Open 3 Heartsteel (Sett, Kayn, Ezreal) early. Ezreal holds AD items.',
        planVi: 'Mở 3 Heartsteel (Sett, Kayn, Ezreal) sớm. Ezreal cầm tạm đồ AD.',
        units: [
          { unitId: 'sett', row: 0, col: 3, items: ['warmog_s_armor'] },
          { unitId: 'kayn', row: 0, col: 4 },
          { unitId: 'ezreal', row: 3, col: 6, isCarry: true, items: ['infinity_edge'] },
          { unitId: 'varus', row: 3, col: 0 },
        ],
      },
      stage3: {
        levelTarget: 'Lvl 6 @ 3-2',
        planEn: 'Field 4 unique Heartsteel/Prodigy at Level 7 to unlock Alune (bridge to Aphelios).',
        planVi: 'Đặt 4 Heartsteel/Prodigy độc nhất ở Cấp 7 để mở Alune (cầu nối lên Aphelios).',
        units: [
          { unitId: 'sett', row: 0, col: 2 },
          { unitId: 'k_sante', row: 0, col: 3, items: ['warmog_s_armor'] },
          { unitId: 'kayn', row: 0, col: 4 },
          { unitId: 'ezreal', row: 3, col: 6, isCarry: true, items: ['infinity_edge', 'last_whisper'] },
          { unitId: 'malzahar', row: 3, col: 0 },
          { unitId: 'lux', row: 3, col: 1 },
        ],
      },
      stage4: {
        levelTarget: 'Lvl 8 @ 4-2',
        planEn: 'Upgrade Alune 2 or Yone 2 to unlock buffed Aphelios (AD 65 in Patch 19.2).',
        planVi: 'Nâng Alune 2 hoặc Yone 2 để mở Aphelios (đã buff AD gốc lên 65 ở 19.2).',
        units: [
          { unitId: 'k_sante', row: 0, col: 3, items: ['warmog_s_armor', 'evenshroud'] },
          { unitId: 'sett', row: 0, col: 2 },
          { unitId: 'yone', row: 0, col: 4, items: ['bloodthirster', 'titan_s_resolve'] },
          { unitId: 'kayn', row: 0, col: 1 },
          { unitId: 'ezreal', row: 3, col: 0 },
          { unitId: 'alune', row: 3, col: 1 },
          { unitId: 'aphelios', row: 3, col: 6, isCarry: true, items: ['guinsoo_s_rageblade', 'infinity_edge', 'kraken_s_fury'] },
          { unitId: 'dr_mundo', row: 0, col: 5 },
        ],
      },
      stage5: {
        levelTarget: 'Lvl 9 @ 5-1',
        planEn: 'Add Yasuo/Smeech for Slayer cap alongside Aphelios + Yone.',
        planVi: 'Kẹp Yasuo hoặc Smeech nâng trần sát thương cùng Aphelios + Yone.',
        units: [
          { unitId: 'dr_mundo', row: 0, col: 3, items: ['warmog_s_armor', 'evenshroud'] },
          { unitId: 'k_sante', row: 0, col: 2 },
          { unitId: 'sett', row: 0, col: 1 },
          { unitId: 'yone', row: 0, col: 4, items: ['bloodthirster', 'titan_s_resolve'] },
          { unitId: 'kayn', row: 0, col: 5 },
          { unitId: 'ezreal', row: 3, col: 0 },
          { unitId: 'alune', row: 3, col: 1 },
          { unitId: 'aphelios', row: 3, col: 6, isCarry: true, items: ['guinsoo_s_rageblade', 'infinity_edge', 'kraken_s_fury'] },
          { unitId: 'yasuo', row: 0, col: 6 },
        ],
      },
    },
  },
  {
    id: 'beach_pop_renekton',
    nameEn: 'Beach Pop Renekton & Ashe',
    nameVi: 'Beach Pop Renekton & Ashe',
    tier: 'B',
    carryId: 'taliyah',
    coreTraits: ['juggernaut', 'frontman', 'swiftstriker'],
    coreItemIds: ['warmog_s_armor', 'evenshroud', 'guinsoo_s_rageblade', 'spear_of_shojin'],
    stages: {
      stage2: {
        levelTarget: 'Lvl 4 @ 2-1',
        planEn: 'Put 2 items on Taric/Zoe/Renekton to unlock Ashe early. Renekton tanks hard at 2*.',
        planVi: 'Gắn 2 đồ lên Taric/Zoe/Renekton để mở Ashe sớm. Renekton 2 sao giữ máu rất khỏe.',
        units: [
          { unitId: 'renekton', row: 0, col: 3, items: ['warmog_s_armor', 'evenshroud'] },
          { unitId: 'taric', row: 0, col: 2 },
          { unitId: 'zoe', row: 3, col: 0 },
          { unitId: 'ashe', row: 3, col: 6, isCarry: true },
        ],
      },
      stage3: {
        levelTarget: 'Lvl 6 @ 3-2',
        planEn: 'Pair Syndra + Graves; keep Juggernaut active toward Zac unlock at Level 7.',
        planVi: 'Ghép Syndra + Graves; giữ Juggernaut hướng mở Zac khi chạm Cấp 7.',
        units: [
          { unitId: 'renekton', row: 0, col: 3, items: ['warmog_s_armor', 'evenshroud'] },
          { unitId: 'taric', row: 0, col: 2 },
          { unitId: 'graves', row: 0, col: 4 },
          { unitId: 'zoe', row: 3, col: 0 },
          { unitId: 'syndra', row: 3, col: 1 },
          { unitId: 'ashe', row: 3, col: 6, isCarry: true, items: ['guinsoo_s_rageblade'] },
        ],
      },
      stage4: {
        levelTarget: 'Lvl 8 @ 4-2',
        planEn: 'Field 5 unique Beach Pop/Juggernaut at Lv7 for Zac; spread 1-4g costs for Taliyah.',
        planVi: 'Đặt 5 Beach Pop/Juggernaut ở Cấp 7 mở Zac; rải đủ mốc 1-4g mở Taliyah.',
        units: [
          { unitId: 'zac', row: 0, col: 3, items: ['warmog_s_armor', 'sunfire_cape'] },
          { unitId: 'renekton', row: 0, col: 2 },
          { unitId: 'taric', row: 0, col: 4 },
          { unitId: 'graves', row: 0, col: 1 },
          { unitId: 'zoe', row: 3, col: 0 },
          { unitId: 'syndra', row: 3, col: 1 },
          { unitId: 'ashe', row: 3, col: 6, items: ['guinsoo_s_rageblade'] },
          { unitId: 'taliyah', row: 3, col: 5, isCarry: true, items: ['spear_of_shojin', 'jeweled_gauntlet'] },
        ],
      },
      stage5: {
        levelTarget: 'Lvl 9 @ 5-1',
        planEn: 'Upgrade Zac + Dr. Mundo/Nunu frontline to buy Taliyah double-cast windows.',
        planVi: 'Bổ sung Dr. Mundo hoặc Nunu tăng độ lì cho Taliyah xả chiêu nhiều nhịp.',
        units: [
          { unitId: 'zac', row: 0, col: 3, items: ['warmog_s_armor', 'sunfire_cape'] },
          { unitId: 'renekton', row: 0, col: 2 },
          { unitId: 'dr_mundo', row: 0, col: 4 },
          { unitId: 'taric', row: 0, col: 1 },
          { unitId: 'graves', row: 1, col: 4 },
          { unitId: 'zoe', row: 3, col: 0 },
          { unitId: 'syndra', row: 3, col: 1 },
          { unitId: 'ashe', row: 3, col: 6, items: ['guinsoo_s_rageblade'] },
          { unitId: 'taliyah', row: 3, col: 5, isCarry: true, items: ['spear_of_shojin', 'jeweled_gauntlet'] },
        ],
      },
    },
  },
  {
    id: 'edm_jax_vi',
    nameEn: 'EDM Jax & Vi Tempo',
    nameVi: 'EDM Jax & Vi Flex',
    tier: 'B',
    carryId: 'vi',
    coreTraits: ['edm', 'bodyguard', 'juggernaut'],
    coreItemIds: ['bloodthirster', 'spear_of_shojin', 'titan_s_resolve', 'warmog_s_armor'],
    stages: {
      stage2: {
        levelTarget: 'Lvl 4 @ 2-1',
        planEn: 'Post-19.2b Jax is a strong tempo holder, not forced 3*. Slam bruiser AP items.',
        planVi: 'Sau 19.2b Jax vẫn cầm đồ giữ máu rất tốt nhưng đừng cố ép Jax 3 nếu tranh bài.',
        units: [
          { unitId: 'jax', row: 0, col: 3, isCarry: true, items: ['bloodthirster'] },
          { unitId: 'kennen', row: 0, col: 2 },
          { unitId: 'lillia', row: 0, col: 4 },
          { unitId: 'yunara', row: 3, col: 6 },
        ],
      },
      stage3: {
        levelTarget: 'Lvl 6 @ 3-2',
        planEn: 'Hold Bodyguard + Swiftstriker while saving gold to push Level 8 for Vi.',
        planVi: 'Giữ Bodyguard + Swiftstriker và tích vàng đẩy Cấp 8 tìm Vi kích EDM.',
        units: [
          { unitId: 'jax', row: 0, col: 3, isCarry: true, items: ['bloodthirster', 'spear_of_shojin', 'titan_s_resolve'] },
          { unitId: 'nasus', row: 0, col: 2 },
          { unitId: 'kennen', row: 0, col: 4 },
          { unitId: 'lillia', row: 0, col: 1 },
          { unitId: 'yunara', row: 3, col: 6 },
          { unitId: 'ziggs', row: 3, col: 0 },
        ],
      },
      stage4: {
        levelTarget: 'Lvl 8 @ 4-2',
        planEn: 'Pair Vi + Jax for EDM pulse; transfer extra fighter items onto Vi 2.',
        planVi: 'Kẹp Vi + Jax kích EDM; dồn đồ đấu sĩ dư sang Vi 2 để giữ nhịp Vòng 4.',
        units: [
          { unitId: 'vi', row: 0, col: 3, isCarry: true, items: ['bloodthirster', 'titan_s_resolve'] },
          { unitId: 'jax', row: 0, col: 2, items: ['bloodthirster', 'spear_of_shojin', 'titan_s_resolve'] },
          { unitId: 'leona', row: 0, col: 4, items: ['warmog_s_armor'] },
          { unitId: 'braum', row: 0, col: 1 },
          { unitId: 'yorick', row: 0, col: 5 },
          { unitId: 'lux', row: 3, col: 0 },
          { unitId: 'kayle', row: 3, col: 6 },
          { unitId: 'zoe', row: 3, col: 5 },
        ],
      },
      stage5: {
        levelTarget: 'Lvl 9 @ 5-1',
        planEn: 'Flex 5-cost front/backline around EDM pulse; add Nunu/Dr. Mundo for stall.',
        planVi: 'Flex thêm tướng 5-tiền quanh xung nhịp EDM; kẹp Dr. Mundo hoặc Nunu kéo giao tranh.',
        units: [
          { unitId: 'vi', row: 0, col: 3, isCarry: true, items: ['bloodthirster', 'titan_s_resolve', 'sterak_s_gage'] },
          { unitId: 'jax', row: 0, col: 2, items: ['bloodthirster', 'spear_of_shojin', 'titan_s_resolve'] },
          { unitId: 'dr_mundo', row: 0, col: 4, items: ['warmog_s_armor'] },
          { unitId: 'leona', row: 0, col: 1 },
          { unitId: 'nunu_willump', row: 0, col: 5 },
          { unitId: 'yorick', row: 1, col: 2 },
          { unitId: 'kayle', row: 3, col: 6 },
          { unitId: 'zeri', row: 3, col: 0 },
          { unitId: 'lux', row: 3, col: 5 },
        ],
      },
    },
  },
  {
    id: 'hyperpop_teemo',
    nameEn: 'Hyperpop Ziggs -> Teemo',
    nameVi: 'Hyperpop Ziggs -> Teemo',
    tier: 'A',
    carryId: 'teemo',
    coreTraits: ['hyperpop', 'arcanist', 'frontman'],
    coreItemIds: ['spear_of_shojin', 'morellonomicon', 'adaptive_helm', 'warmog_s_armor'],
    stages: {
      stage2: {
        levelTarget: 'Lvl 4 @ 2-1',
        planEn: 'Put 1 item on Ziggs 2 to unlock Kobuko. Stack mana items for 10 Hyperpop casts (Lulu).',
        planVi: 'Ziggs 2 cầm 1 đồ mở Kobuko. Ưu tiên đồ Mana để tích nhanh 10 lần tung chiêu mở Lulu.',
        units: [
          { unitId: 'kobuko', row: 0, col: 3, items: ['warmog_s_armor'] },
          { unitId: 'elise', row: 0, col: 2 },
          { unitId: 'ziggs', row: 3, col: 0, isCarry: true, items: ['spear_of_shojin'] },
          { unitId: 'lulu', row: 3, col: 6 },
        ],
      },
      stage3: {
        levelTarget: 'Lvl 6 @ 3-2',
        planEn: 'Score 5 kills with Hyperpop active for Tristana; build Hype toward 900 for Teemo.',
        planVi: 'Hạ gục 5 mạng khi kích Hyperpop mở Tristana; tiếp tục tích đủ 900 Hype mở Teemo.',
        units: [
          { unitId: 'kobuko', row: 0, col: 3, items: ['warmog_s_armor'] },
          { unitId: 'annie', row: 0, col: 2 },
          { unitId: 'elise', row: 0, col: 4 },
          { unitId: 'ziggs', row: 3, col: 0, isCarry: true, items: ['spear_of_shojin', 'morellonomicon'] },
          { unitId: 'lulu', row: 3, col: 6 },
          { unitId: 'tristana', row: 3, col: 5 },
        ],
      },
      stage4: {
        levelTarget: 'Lvl 8 @ 4-2',
        planEn: 'Cross 900 Hype to unlock Teemo; move AP/Burn trio from Ziggs onto Teemo.',
        planVi: 'Vượt mốc 900 Hype mở Teemo; chuyển bộ đồ AP/Thiêu Đốt từ Ziggs sang Teemo.',
        units: [
          { unitId: 'kobuko', row: 0, col: 3, items: ['warmog_s_armor', 'gargoyle_stoneplate'] },
          { unitId: 'shyvana', row: 0, col: 2 },
          { unitId: 'annie', row: 0, col: 4 },
          { unitId: 'swain', row: 0, col: 1 },
          { unitId: 'ziggs', row: 3, col: 0 },
          { unitId: 'lulu', row: 3, col: 1 },
          { unitId: 'tristana', row: 3, col: 5 },
          { unitId: 'teemo', row: 3, col: 6, isCarry: true, items: ['spear_of_shojin', 'morellonomicon', 'adaptive_helm'] },
        ],
      },
      stage5: {
        levelTarget: 'Lvl 9 @ 5-1',
        planEn: 'Add Mel/Vladimir (Lv8 solo front row trick) to spike Arcanist + Hype utility.',
        planVi: 'Kẹp thêm Mel hoặc Vladimir tăng trần phép thuật và khống chế cuối trận.',
        units: [
          { unitId: 'kobuko', row: 0, col: 3, items: ['warmog_s_armor', 'gargoyle_stoneplate'] },
          { unitId: 'shyvana', row: 0, col: 2 },
          { unitId: 'annie', row: 0, col: 4 },
          { unitId: 'swain', row: 0, col: 1 },
          { unitId: 'ziggs', row: 3, col: 0 },
          { unitId: 'lulu', row: 3, col: 1 },
          { unitId: 'tristana', row: 3, col: 5 },
          { unitId: 'mel', row: 3, col: 4 },
          { unitId: 'teemo', row: 3, col: 6, isCarry: true, items: ['spear_of_shojin', 'morellonomicon', 'adaptive_helm'] },
        ],
      },
    },
  },
  {
    id: 'classical_gu_feng',
    nameEn: 'Gu Feng Xayah & Lee Sin',
    nameVi: 'Cổ Phong Xayah & Lee Sin',
    tier: 'A',
    carryId: 'lee_sin',
    coreTraits: ['gu_feng', 'hitmaker', 'classical'],
    coreItemIds: ['bloodthirster', 'titan_s_resolve', 'last_whisper', 'warmog_s_armor'],
    stages: {
      stage2: {
        levelTarget: 'Lvl 4 @ 2-1',
        planEn: 'Katarina holds 2 items early to unlock Samira. Nasus anchors frontline.',
        planVi: 'Cho Katarina cầm 2 đồ sớm mở Samira. Nasus giữ tuyến đầu.',
        units: [
          { unitId: 'nasus', row: 0, col: 3, items: ['warmog_s_armor'] },
          { unitId: 'katarina', row: 0, col: 2, items: ['bloodthirster'] },
          { unitId: 'renata_glasc', row: 3, col: 0 },
          { unitId: 'samira', row: 3, col: 6, isCarry: true },
        ],
      },
      stage3: {
        levelTarget: 'Lvl 6 @ 3-2',
        planEn: 'Keep Classical Captivate ticking for Thresh; slot Xayah immediately when seen.',
        planVi: 'Tích đều giây Mê Hoặc của Classical để mở Thresh; thấy Xayah là kẹp ngay để tính nhiệm vụ.',
        units: [
          { unitId: 'nasus', row: 0, col: 2, items: ['warmog_s_armor'] },
          { unitId: 'katarina', row: 0, col: 3, items: ['bloodthirster'] },
          { unitId: 'renata_glasc', row: 3, col: 0 },
          { unitId: 'samira', row: 3, col: 5 },
          { unitId: 'senna', row: 3, col: 6 },
          { unitId: 'thresh', row: 0, col: 4 },
        ],
      },
      stage4: {
        levelTarget: 'Lvl 8 @ 4-2',
        planEn: 'Field Xayah constantly to unlock Wukong (25k dmg), Janna (25g interest), Lee Sin (40 player dmg).',
        planVi: 'Luôn đặt Xayah trên bàn để mở bộ ba Wukong (25k dmg), Janna (25g lợi tức), Lee Sin (40 HP).',
        units: [
          { unitId: 'wukong', row: 0, col: 3, items: ['warmog_s_armor', 'evenshroud'] },
          { unitId: 'thresh', row: 0, col: 2 },
          { unitId: 'lee_sin', row: 0, col: 4, isCarry: true, items: ['bloodthirster', 'titan_s_resolve'] },
          { unitId: 'nasus', row: 0, col: 1 },
          { unitId: 'xayah', row: 3, col: 6, items: ['last_whisper'] },
          { unitId: 'janna', row: 3, col: 5 },
          { unitId: 'jhin', row: 3, col: 0 },
          { unitId: 'miss_fortune', row: 3, col: 1 },
        ],
      },
      stage5: {
        levelTarget: 'Lvl 9 @ 5-1',
        planEn: 'Upgrade Wukong/Lee Sin 2 and pair with Miss Fortune + Janna for Gu Feng 4.',
        planVi: 'Nâng Wukong/Lee Sin 2, kẹp Miss Fortune + Janna hoàn thiện Cổ Phong 4.',
        units: [
          { unitId: 'wukong', row: 0, col: 3, items: ['warmog_s_armor', 'evenshroud'] },
          { unitId: 'thresh', row: 0, col: 2 },
          { unitId: 'lee_sin', row: 0, col: 4, isCarry: true, items: ['bloodthirster', 'titan_s_resolve', 'sterak_s_gage'] },
          { unitId: 'dr_mundo', row: 0, col: 5 },
          { unitId: 'nasus', row: 0, col: 1 },
          { unitId: 'xayah', row: 3, col: 6, items: ['last_whisper'] },
          { unitId: 'janna', row: 3, col: 5 },
          { unitId: 'jhin', row: 3, col: 0 },
          { unitId: 'miss_fortune', row: 3, col: 1 },
        ],
      },
    },
  },
  // 3 Verified High-Performing Challenger Playbooks mined from 2,240 VN2+KR boards (Dec 2026)
  {
    id: 'renegade_graves_evelynn',
    nameEn: 'Renegade Graves & Evelynn (VN2+KR #1)',
    nameVi: 'Renegade Graves & Evelynn (Top 1 VN2+KR)',
    tier: 'S',
    carryId: 'graves',
    coreTraits: ['renegade', 'k_da', 'true_damage'],
    coreItemIds: ['hand_of_justice', 'edge_of_night', 'striker_s_flail', 'nashor_s_tooth'],
    stages: {
      stage2: {
        levelTarget: 'Lvl 4 @ 2-1',
        planEn: 'Open K/DA + True Damage with Qiyana, Kennen, Gragas to unlock Evelynn immediately (3 unique).',
        planVi: 'Mở K/DA + True Damage với Qiyana, Kennen, Gragas để mở khóa Evelynn ngay (3 tướng khác nhau).',
        units: [
          { unitId: 'gragas', row: 0, col: 3 },
          { unitId: 'kennen', row: 0, col: 2 },
          { unitId: 'qiyana', row: 0, col: 4, isCarry: true, items: ['hand_of_justice'] },
          { unitId: 'evelynn', row: 1, col: 3 },
        ],
      },
      stage3: {
        levelTarget: 'Lvl 6 @ 3-2',
        planEn: 'Slow roll or push 7 with Ekko + Graves. Avg 2.61 / 83.3% Top4 across VN2+KR Challengers (n=18).',
        planVi: 'Giữ nhịp cùng Ekko + Graves. Đạt Avg 2.61 / 83.3% Top4 ở Thách Đấu VN2+KR (n=18).',
        units: [
          { unitId: 'gragas', row: 0, col: 2 },
          { unitId: 'ekko', row: 0, col: 3, items: ['evenshroud'] },
          { unitId: 'kennen', row: 0, col: 4 },
          { unitId: 'qiyana', row: 0, col: 1 },
          { unitId: 'evelynn', row: 1, col: 5, items: ['jeweled_gauntlet', 'nashor_s_tooth'] },
          { unitId: 'graves', row: 0, col: 5, isCarry: true, items: ['hand_of_justice', 'edge_of_night'] },
        ],
      },
      stage4: {
        levelTarget: 'Lvl 8 @ 4-2',
        planEn: 'Give Evelynn JG+Nashor+Rabadon (avg 2.38, 88% Top4) and Graves HoJ+DB+Sterak.',
        planVi: 'Đưa Evelynn bộ JG+Nashor+Mũ Phù Thủy (Avg 2.38, 88% Top4) và Graves HoJ+Kiếm Tử Thần+Sterak.',
        units: [
          { unitId: 'ekko', row: 0, col: 3, items: ['evenshroud', 'sunfire_cape'] },
          { unitId: 'gragas', row: 0, col: 2 },
          { unitId: 'kennen', row: 0, col: 4 },
          { unitId: 'qiyana', row: 0, col: 1 },
          { unitId: 'k_sante', row: 0, col: 5 },
          { unitId: 'evelynn', row: 1, col: 6, items: ['jeweled_gauntlet', 'nashor_s_tooth', 'rabadon_s_deathcap'] },
          { unitId: 'graves', row: 0, col: 6, isCarry: true, items: ['hand_of_justice', 'deathblade', 'sterak_s_gage'] },
          { unitId: 'neeko', row: 3, col: 0 },
        ],
      },
      stage5: {
        levelTarget: 'Lvl 9 @ 5-1',
        planEn: 'Cap with 5g flex frontline or True Damage Akali while protecting Evelynn/Graves flank.',
        planVi: 'Cap thêm tank 5g hoặc Akali True Damage, giữ sườn cho Evelynn + Graves càn quét.',
        units: [
          { unitId: 'ekko', row: 0, col: 3, items: ['evenshroud', 'sunfire_cape'] },
          { unitId: 'gragas', row: 0, col: 2 },
          { unitId: 'kennen', row: 0, col: 4 },
          { unitId: 'qiyana', row: 0, col: 1 },
          { unitId: 'k_sante', row: 0, col: 5 },
          { unitId: 'dr_mundo', row: 0, col: 0 },
          { unitId: 'evelynn', row: 1, col: 6, items: ['jeweled_gauntlet', 'nashor_s_tooth', 'rabadon_s_deathcap'] },
          { unitId: 'graves', row: 0, col: 6, isCarry: true, items: ['hand_of_justice', 'deathblade', 'sterak_s_gage'] },
          { unitId: 'neeko', row: 3, col: 0 },
        ],
      },
    },
  },
  {
    id: 'bodyguard_jax_kda',
    nameEn: 'K/DA Bodyguard Jax (Shojin Trio)',
    nameVi: 'K/DA Bodyguard Jax (BT + Shojin + Titan)',
    tier: 'S',
    carryId: 'jax',
    coreTraits: ['bodyguard', 'k_da', 'classical'],
    coreItemIds: ['bloodthirster', 'spear_of_shojin', 'titan_s_resolve', 'morellonomicon'],
    stages: {
      stage2: {
        levelTarget: 'Lvl 4 @ 2-1',
        planEn: 'Slam BT+Shojin+Titan on Jax (127/196 Challenger Jaxes run this exact trio, avg 3.85).',
        planVi: 'Ghép chuẩn BT+Shojin+Titan cho Jax (127/196 Jax Thách Đấu dùng bộ này, Avg 3.85).',
        units: [
          { unitId: 'jax', row: 0, col: 3, isCarry: true, items: ['bloodthirster', 'spear_of_shojin'] },
          { unitId: 'lillia', row: 0, col: 2 },
          { unitId: 'nasus', row: 0, col: 4 },
          { unitId: 'seraphine', row: 3, col: 6 },
        ],
      },
      stage3: {
        levelTarget: 'Lvl 6 @ 3-2',
        planEn: 'Pair Seraphine + Nasus + Lillia + K\'Sante (90%+ Top-4 co-occurrence in VN2+KR).',
        planVi: 'Giữ khung Seraphine + Nasus + Lillia + K\'Sante (cặp đồng xuất hiện >90% Top 4 VN2+KR).',
        units: [
          { unitId: 'jax', row: 0, col: 3, isCarry: true, items: ['bloodthirster', 'spear_of_shojin', 'titan_s_resolve'] },
          { unitId: 'lillia', row: 0, col: 2 },
          { unitId: 'nasus', row: 0, col: 4 },
          { unitId: 'k_sante', row: 0, col: 1 },
          { unitId: 'kennen', row: 0, col: 5 },
          { unitId: 'seraphine', row: 3, col: 6, items: ['morellonomicon'] },
        ],
      },
      stage4: {
        levelTarget: 'Lvl 8 @ 4-2',
        planEn: 'Avg 3.33 / 83.3% Top4 / 22.2% Winrate (n=18) in Classical+K/DA shell; avoid greedy 1* swaps.',
        planVi: 'Đạt Avg 3.33 / 83.3% Top4 / 22.2% Win (n=18) với khung Classical+K/DA.',
        units: [
          { unitId: 'jax', row: 0, col: 3, isCarry: true, items: ['bloodthirster', 'spear_of_shojin', 'titan_s_resolve'] },
          { unitId: 'lillia', row: 0, col: 2 },
          { unitId: 'nasus', row: 0, col: 4 },
          { unitId: 'k_sante', row: 0, col: 1 },
          { unitId: 'kennen', row: 0, col: 5 },
          { unitId: 'leona', row: 0, col: 6, items: ['gargoyle_stoneplate'] },
          { unitId: 'seraphine', row: 3, col: 6, items: ['morellonomicon'] },
          { unitId: 'ahri', row: 3, col: 0 },
        ],
      },
      stage5: {
        levelTarget: 'Lvl 9 @ 5-1',
        planEn: 'Add Vi for EDM pulse or Cap with 5g frontline; keep Shojin ticking on Jax.',
        planVi: 'Kẹp thêm Vi kích EDM hoặc tank 5g để Jax liên tục xả chiêu nhờ Shojin.',
        units: [
          { unitId: 'jax', row: 0, col: 3, isCarry: true, items: ['bloodthirster', 'spear_of_shojin', 'titan_s_resolve'] },
          { unitId: 'vi', row: 0, col: 2 },
          { unitId: 'lillia', row: 0, col: 1 },
          { unitId: 'nasus', row: 0, col: 4 },
          { unitId: 'k_sante', row: 0, col: 5 },
          { unitId: 'leona', row: 0, col: 6, items: ['gargoyle_stoneplate'] },
          { unitId: 'kennen', row: 1, col: 4 },
          { unitId: 'seraphine', row: 3, col: 6, items: ['morellonomicon'] },
          { unitId: 'ahri', row: 3, col: 0 },
        ],
      },
    },
  },
  {
    id: 'rock_alistar_pyke',
    nameEn: 'Rock Arcanist Alistar & Pyke',
    nameVi: 'Rock Arcanist Alistar & Pyke',
    tier: 'S',
    carryId: 'pyke',
    coreTraits: ['rock', 'arcanist', 'frontman'],
    coreItemIds: ['protector_s_vow', 'void_staff', 'nashor_s_tooth', 'striker_s_flail'],
    stages: {
      stage2: {
        levelTarget: 'Lvl 4 @ 2-1',
        planEn: 'Open Frontman/Arcanist; prep Chain Vest for a Caster/Marksman at Lv7 to unlock Alistar.',
        planVi: 'Mở Frontman/Arcanist; giữ sẵn Giáp Lưới gắn tướng phép ở Cấp 7 để mở Alistar.',
        units: [
          { unitId: 'swain', row: 0, col: 3, items: ['protector_s_vow'] },
          { unitId: 'galio', row: 0, col: 2 },
          { unitId: 'bard', row: 3, col: 0 },
          { unitId: 'lux', row: 3, col: 6, isCarry: true },
        ],
      },
      stage3: {
        levelTarget: 'Lvl 6 @ 3-2',
        planEn: 'Hold 50g+ economy toward Pyke unlock (85g at Lv7+) while stacking Protector\'s Vow.',
        planVi: 'Giữ vàng hướng mốc 85g ở Cấp 7 để mở Pyke; gom thêm Lời Thề Hộ Vệ cho Alistar.',
        units: [
          { unitId: 'swain', row: 0, col: 2 },
          { unitId: 'galio', row: 0, col: 3 },
          { unitId: 'locke', row: 0, col: 4 },
          { unitId: 'bard', row: 3, col: 0 },
          { unitId: 'lux', row: 3, col: 6 },
          { unitId: 'mel', row: 3, col: 5, items: ['void_staff'] },
        ],
      },
      stage4: {
        levelTarget: 'Lvl 8 @ 4-2',
        planEn: 'Stack Protector\'s Vow on Alistar (x3 Vow n=22, avg 3.27, 68% Top4). Pair Mel + Pyke.',
        planVi: 'Dồn Lời Thề Hộ Vệ cho Alistar (3x Vow n=22, Avg 3.27, 68% Top4). Kẹp Mel + Pyke.',
        units: [
          { unitId: 'alistar', row: 0, col: 3, items: ['protector_s_vow', 'protector_s_vow', 'gargoyle_stoneplate'] },
          { unitId: 'galio', row: 0, col: 2 },
          { unitId: 'locke', row: 0, col: 4 },
          { unitId: 'swain', row: 0, col: 1 },
          { unitId: 'pyke', row: 0, col: 5, isCarry: true, items: ['nashor_s_tooth', 'striker_s_flail'] },
          { unitId: 'bard', row: 3, col: 0 },
          { unitId: 'mel', row: 3, col: 6, items: ['void_staff', 'morellonomicon'] },
          { unitId: 'aurora', row: 3, col: 5 },
        ],
      },
      stage5: {
        levelTarget: 'Lvl 9 @ 5-1',
        planEn: 'Avg 3.61 / 61.1% Top4 / 22.2% Winrate (n=18) in VN2+KR. Finish 3x Vow if dropped.',
        planVi: 'Đạt Avg 3.61 / 61.1% Top4 / 22.2% Win (n=18) ở VN2+KR. Đủ đồ thì ghép full 3 Lời Thề cho Alistar.',
        units: [
          { unitId: 'alistar', row: 0, col: 3, items: ['protector_s_vow', 'protector_s_vow', 'protector_s_vow'] },
          { unitId: 'galio', row: 0, col: 2 },
          { unitId: 'locke', row: 0, col: 4 },
          { unitId: 'swain', row: 0, col: 1 },
          { unitId: 'pyke', row: 0, col: 5, isCarry: true, items: ['nashor_s_tooth', 'striker_s_flail', 'edge_of_night'] },
          { unitId: 'dr_mundo', row: 0, col: 6 },
          { unitId: 'bard', row: 3, col: 0 },
          { unitId: 'mel', row: 3, col: 6, items: ['void_staff', 'morellonomicon'] },
          { unitId: 'aurora', row: 3, col: 5 },
        ],
      },
    },
  },
];

export function matchPlaybooks(
  units: HexUnit[],
  heldComponents: string[],
  index: BuilderIndex,
  golemEmblems: string[] = [],
): MatchedPlaybook[] {
  const boardIds = new Set(units.map((u) => u.unitId));
  const boardTraitIds = new Set<string>(golemEmblems.filter((tid) => index.traitsById.has(tid)));
  const boardItems = new Set<string>();

  for (const hex of units) {
    const cu = index.unitsById.get(hex.unitId);
    if (!cu) continue;
    for (const tn of cu.traits) {
      const t = index.traitsByName.get(tn.toLowerCase());
      if (t) boardTraitIds.add(t.id);
    }
    for (const iid of hex.itemIds) boardItems.add(iid);
  }

  // Craftable items from held components
  const craftableIds = new Set<string>();
  for (let i = 0; i < heldComponents.length; i++) {
    for (let j = i + 1; j < heldComponents.length; j++) {
      const built = index.componentPairMap.get(makePairKey(heldComponents[i], heldComponents[j]));
      if (built) craftableIds.add(built.id);
    }
  }

  const results: MatchedPlaybook[] = SET19_PLAYBOOKS.map((pb) => {
    const allStageUnits = new Set<string>();
    for (const st of Object.values(pb.stages)) {
      for (const u of st.units) allStageUnits.add(u.unitId);
    }

    const overlapUnits = Array.from(boardIds).filter((id) => allStageUnits.has(id));
    const sharedTraits = pb.coreTraits.filter((tid) => boardTraitIds.has(tid));
    const itemHits = pb.coreItemIds.filter((iid) => boardItems.has(iid) || craftableIds.has(iid));

    let raw = 0;
    if (boardIds.size > 0) {
      raw += overlapUnits.length * 22;
      raw += sharedTraits.length * 14;
      if (boardIds.has(pb.carryId)) raw += 26;
    }
    raw += itemHits.length * 12;
    if (pb.tier === 'S') raw += 4;

    const matchPct = boardIds.size === 0 && heldComponents.length === 0
      ? (pb.tier === 'S' ? 88 : 76)
      : Math.min(99, Math.max(12, Math.round(raw)));

    // Identify early non-carry opener acting as item holder / trait bridge
    let holderNoteVi: string | null = null;
    let holderNoteEn: string | null = null;
    const openerHolder = units.find((hu) => {
      const u = index.unitsById.get(hu.unitId);
      return u && u.cost <= 2 && hu.unitId !== pb.carryId && allStageUnits.has(hu.unitId);
    });
    if (openerHolder) {
      const u = index.unitsById.get(openerHolder.unitId)!;
      const carry = index.unitsById.get(pb.carryId);
      const isTank = u.cardRole === 'tank';
      holderNoteVi = isTank
        ? `${u.viName} làm dàn chắn & cầu nối tộc sang ${carry?.viName ?? pb.carryId}`
        : `${u.viName} cầm đồ tạm rồi chuyển sang ${carry?.viName ?? pb.carryId}`;
      holderNoteEn = isTank
        ? `${u.displayName} bridges traits & holds tank items into ${carry?.displayName ?? pb.carryId}`
        : `${u.displayName} holds items early into ${carry?.displayName ?? pb.carryId}`;
    }

    return {
      playbook: pb,
      matchPct,
      overlapUnits,
      holderNoteVi,
      holderNoteEn,
    };
  });

  results.sort((a, b) => b.matchPct - a.matchPct);
  return results.slice(0, 3);
}
