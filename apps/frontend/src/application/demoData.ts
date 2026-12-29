import type { Citation, MessageOut, Session, Suggestion } from '../domain/entities/chat';
import type { Mode, UiLang } from '../domain/entities/tft';

export interface DemoSessionBundle {
  session: Session;
  messages: MessageOut[];
}

export interface MetaCompDef {
  id: string;
  name: string;
  viName: string;
  tier: 'S' | 'A' | 'B';
  top4Rate: string;
  avgPlace: string;
  carryId: string;
  carryName: string;
  carryItemIds: string[];
  carryItemNames: string[];
  unitIds: string[];
  unitNames: string[];
  traits: Array<{ name: string; count: number }>;
  tags: Array<'fast8' | 'reroll' | 'flex' | 'cap7'>;
  econEn: string;
  econVi: string;
  timingEn: string;
  timingVi: string;
  riskEn: string;
  riskVi: string;
}

export const DEMO_SNAPSHOT_LABEL = 'Set 19 · Patch 19.2b (Snapshot)';

const CDRAGON_GAME = 'https://raw.communitydragon.org/latest/game/';

export const SET19_META_COMP_DEFS: MetaCompDef[] = [
  {
    id: 'kda_akali_ahri',
    name: 'K/DA Akali & Ahri (Level 8 Cap)',
    viName: 'K/DA Akali & Ahri (Cap Cấp 8)',
    tier: 'S',
    top4Rate: '59.4',
    avgPlace: '3.82',
    carryId: 'akali_kda',
    carryName: 'Akali (K/DA)',
    carryItemIds: ['bloodthirster', 'infinity_edge', 'adaptive_helm'],
    carryItemNames: ['Bloodthirster', 'Infinity Edge', 'Adaptive Helm'],
    unitIds: ['lillia', 'neeko', 'gragas', 'evelynn', 'kai_sa', 'ahri', 'leona', 'akali_kda'],
    unitNames: ['Lillia', 'Neeko', 'Gragas', 'Evelynn', "Kai'Sa", 'Ahri', 'Leona', 'Akali (K/DA)'],
    traits: [{ name: 'K/DA', count: 7 }, { name: 'Bodyguard', count: 2 }],
    tags: ['fast8', 'flex'],
    econEn: 'Hold above 30g at 4-2 and roll lightly to hit 12 unique K/DA star levels for Akali.',
    econVi: 'Giữ trên 30g ở 4-2, roll nhẹ để chạm 12 cấp sao K/DA độc nhất mở khóa Akali.',
    timingEn: 'Unlock K/DA Akali before 4-5; keep True Damage Bling under 320.',
    timingVi: 'Mở Akali (K/DA) trước 4-5; giữ Bling True Damage dưới 320.',
    riskEn: 'Mutually exclusive with True Damage Akali; splitting traits delays frontline 2-stars.',
    riskVi: 'Khóa chéo với Akali (True Damage); chia nhánh sớm làm hụt tank 2 sao.',
  },
  {
    id: 'malzahar_baron',
    name: 'Malzahar Composer -> Baron Nashor 7-Cost',
    viName: 'Malzahar Nhạc Trưởng -> Baron Nashor 7-Tiền',
    tier: 'S',
    top4Rate: '56.8',
    avgPlace: '3.94',
    carryId: 'baron_nashor',
    carryName: 'Baron Nashor',
    carryItemIds: ['adaptive_helm', 'jeweled_gauntlet', 'nashor_s_tooth'],
    carryItemNames: ['Adaptive Helm', 'Jeweled Gauntlet', "Nashor's Tooth"],
    unitIds: ['malzahar', 'dr_mundo', 'leona', 'alistar', 'neeko', 'lux', 'baron_nashor'],
    unitNames: ['Malzahar', 'Dr. Mundo', 'Leona', 'Alistar', 'Neeko', 'Lux', 'Baron Nashor'],
    traits: [{ name: 'One Monster Band', count: 1 }, { name: 'Composer', count: 1 }, { name: 'Prodigy', count: 2 }],
    tags: ['cap7', 'fast8'],
    econEn: 'Buy every Mystical Instrument appearing in shop and itemize Malzahar early for 60,000 damage.',
    econVi: 'Mua mọi Nhạc Cụ Huyền Bí xuất hiện trong shop và dồn đồ Malzahar sớm đủ 60.000 sát thương.',
    timingEn: 'Unlocks Baron Nashor at any level once all 5 instrument rarities are collected.',
    timingVi: 'Mở Baron Nashor ở bất kỳ cấp độ nào ngay khi đủ 5 bậc hiếm Nhạc Cụ.',
    riskEn: 'Missing the 5th instrument stalls your capstone spike; Baron occupies 2 team slots.',
    riskVi: 'Thiếu nhạc cụ thứ 5 làm chậm đột biến cuối trận; Baron chiếm 2 ô đội hình.',
  },
  {
    id: 'true_damage_smeech',
    name: 'True Damage B-Side / Smeech Flex',
    viName: 'True Damage B-Side / Smeech Flex',
    tier: 'A',
    top4Rate: '53.2',
    avgPlace: '4.18',
    carryId: 'smeech',
    carryName: 'Smeech',
    carryItemIds: ['bloodthirster', 'titan_s_resolve', 'steadfast_heart'],
    carryItemNames: ['Bloodthirster', "Titan's Resolve", 'Steadfast Heart'],
    unitIds: ['kennen', 'qiyana', 'ekko', 'senna', 'yasuo', 'akali_true_damage', 'smeech'],
    unitNames: ['Kennen', 'Qiyana', 'Ekko', 'Senna', 'Yasuo', 'Akali (True Damage)', 'Smeech'],
    traits: [{ name: 'True Damage', count: 5 }, { name: 'Slayer', count: 2 }, { name: 'Jazz', count: 1 }],
    tags: ['flex', 'cap7'],
    econEn: 'Open True Damage on Stage 2 to bank Bling toward 320, then cap at Level 9 with 9 non-unique traits.',
    econVi: 'Mở True Damage từ Vòng 2 tích 320 Bling, sau đó lên Cấp 9 kích 9 tộc/hệ mở Smeech.',
    timingEn: 'Hit Yasuo unlock at Level 7+, pivot into Smeech at Level 9 (buffed in Patch 19.2).',
    timingVi: 'Mở Yasuo từ Cấp 7+, xoay sang Smeech ở Cấp 9 (đã được buff ở Patch 19.2).',
    riskEn: 'Falling behind on Bling tempo weakens Stage 4 fights against fast-8 boards.',
    riskVi: 'Hụt nhịp Bling khiến bàn Vòng 4 yếu hơn trước các nhà lên cấp 8 sớm.',
  },
  {
    id: 'ionic_spark_jinx',
    name: 'Ionic Spark Jinx & Annie Tempo',
    viName: 'Ionic Spark Jinx & Annie Nhịp Độ',
    tier: 'A',
    top4Rate: '51.9',
    avgPlace: '4.26',
    carryId: 'jinx',
    carryName: 'Jinx',
    carryItemIds: ['guinsoo_s_rageblade', 'last_whisper', 'infinity_edge'],
    carryItemNames: ["Guinsoo's Rageblade", 'Last Whisper', 'Infinity Edge'],
    unitIds: ['elise', 'yunara', 'annie', 'lux', 'tibbers', 'aurora', 'jinx', 'shyvana'],
    unitNames: ['Elise', 'Yunara', 'Annie', 'Lux', 'Tibbers', 'Aurora', 'Jinx', 'Shyvana'],
    traits: [{ name: 'Ionic Spark', count: 7 }, { name: 'Frontman', count: 2 }, { name: 'Bodyguard', count: 2 }],
    tags: ['reroll', 'fast8'],
    econEn: 'Slam Annie 2-star with 1 item early for Tibbers; equip 3 completed items on an Ionic Spark/Hitmaker at Level 7.',
    econVi: 'Ghép 1 đồ cho Annie 2 sớm để mở Tibbers; đủ 3 đồ trên tướng Ionic Spark/Hitmaker ở Cấp 7 mở Jinx.',
    timingEn: 'Unlock Jinx on your 3-5 or 4-1 rollprep; transition off Annie carry post-19.2b shield nerf.',
    timingVi: 'Mở Jinx ngay lượt 3-5 hoặc 4-1; chuyển dần sát thương sang Jinx sau đợt nerf giáp Annie 19.2b.',
    riskEn: 'Annie shield lost AP scaling in 19.2b (325/375/525 -> 300/350/475); do not force Annie 3 if contested.',
    riskVi: 'Annie bị giảm giáp ở 19.2b (325/375/525 -> 300/350/475); tránh ép Annie 3 khi bị tranh bài.',
  },
];

export function formatMetaCompMarkdown(comp: MetaCompDef, lang: UiLang): string {
  const title = lang === 'vi' ? comp.viName : comp.name;
  return [
    `### Comp: ${title}`,
    `**Tier:** ${comp.tier} | **Top4:** ${comp.top4Rate}% | **Avg Place:** ${comp.avgPlace}`,
    `**Carry:** ${comp.carryName}`,
    `**Items:** ${comp.carryItemNames.map((n) => `[${n}]`).join(' ')}`,
    `**Units:** ${comp.unitNames.join(', ')}`,
    `**Traits:** ${comp.traits.map((t) => `${t.name} (${t.count})`).join(', ')}`,
  ].join('\n');
}

export const SET19_META_COMPS: string[] = SET19_META_COMP_DEFS.map((c) => formatMetaCompMarkdown(c, 'en'));

export const DEMO_CITATIONS: Record<string, Citation> = {
  cdragon: {
    id: 'cit-1',
    source: 'set19_full_demo.json',
    heading: 'CommunityDragon > Set 19 Prismatic Tour (EN + VI)',
    text: 'Official bilingual client data joined by apiName: 94 champions (15x1g, 18x2g, 16x3g, 22x4g, 19x5g, 4x7g), 50 traits with rosters & breakpoint effects, 158 items (10 components, 52 combined, 44 radiants, 31 artifacts, 21 emblems), and 391 augments.',
    score: 0.96,
  },
  mechanics: {
    id: 'cit-2',
    source: 'tft_set19_mechanics_19_2b.json',
    heading: 'Patch 19.2b Hotfix & 32 Champion Unlocks',
    text: 'Patch 19.2b (Dec 18, 2026): targeted hotfix reducing Annie Shield AP (325/375/525 -> 300/350/475) and Jax Empowered Attack AP (200/300/480 -> 190/285/450). Traits, items, and augments unchanged. Baron Nashor unlock: collect all 5 Mystical Instruments via Malzahar Composer trait and deal 60,000 total damage with your strongest Malzahar.',
    score: 0.93,
  },
  prismatic: {
    id: 'cit-3',
    source: 'obsidian:set19-prismatic-notes.md',
    heading: 'Prismatic Tour Quests & 19.2 Item Buffs',
    text: 'Five Prismatic Tour Augments: Heartsteel (7 active + damage/mitigation/heal), Ionic Spark (7->10 active + 10 2-star Fansign signatures), K/DA (21 total star levels -> 4-star scaling), Pentakill (7 active + Pentakill execution + Lv10), True Damage (5 active + alternating A-Side/B-Side win/loss sequence). Patch 19.2 item buffs: Adaptive Helm resists 30->35 (Radiant 80->85), Dragon Claw heal 6%->9%, Nashor Tooth AS 10%->15%, Steadfast Heart HP 250->300.',
    score: 0.89,
  },
};

export const INITIAL_DEMO_SESSIONS: DemoSessionBundle[] = [
  {
    session: {
      id: 'hexline-rag-19-2b',
      title: 'Patch 19.2b Nerfs & Baron Nashor 7-Cost',
      mode: 'rag',
      created_at: '2026-12-29T10:15:00Z',
    },
    messages: [
      {
        role: 'user',
        content: 'What changed in Patch 19.2b for Annie and Jax, and what are Baron Nashor exact stats and unlock quest?',
      },
      {
        role: 'assistant',
        content: [
          'Patch 19.2b (released Dec 18, 2026) is a targeted hotfix hitting only two 2-cost reroll outliers [2]. All values below come directly from the parsed Riot CommunityDragon client data [1]:',
          '- **Annie (2-cost):** We DID Start the Fire shield AP nerfed `325/375/525 -> 300/350/475` (4-star: `700`).',
          '- **Jax (2-cost):** Instant Crush empowered attack AP nerfed `200/300/480 -> 190/285/450` (4-star: `765`). *(Patch 19.2 also trimmed EDM laser `50/75/115 -> 42/63/100`.)*',
          '',
          JSON.stringify({
            type: 'champion',
            id: 'baron_nashor',
            name: 'Baron Nashor',
            cost: 7,
            traits: [{ name: 'One Monster Band', count: 1 }],
            ability: 'Assemble the Ensemble (650/1000/3000 AP + 550/825/2475 AD)',
            role: 'carry',
            rawRole: 'APFighter',
            icon: `${CDRAGON_GAME}tft/plugins/gamefeatures/set_19/content/champions/baronnashor/baronnashor/textures/t_baronnashor19_faceicon.png`,
            stats: { hp: 2500, ad: 140, as: 0.55, armor: 80, mr: 80, mana: '80/120', range: 2, critChance: 0.25 },
            abilityScaling: [
              { label: 'AP Damage', values: '650 / 1000 / 3000' },
              { label: 'AD Damage', values: '550 / 825 / 2475' },
            ],
            unlock: {
              reqLevel: null,
              category: 'Trait / Star-level',
              quest: "Collect all 5 Mystical Instruments via Malzahar's Composer trait and have your strongest Malzahar deal 60,000 total damage.",
            },
          }),
          '',
          JSON.stringify({
            type: 'champion',
            id: 'annie',
            name: 'Annie',
            cost: 2,
            traits: [{ name: 'Ionic Spark', count: 3 }, { name: 'Arcanist', count: 2 }, { name: 'Juggernaut', count: 2 }],
            ability: 'We DID Start the Fire (Shield 300/350/475 AP post-19.2b)',
            role: 'tank',
            rawRole: 'APTank',
            icon: `${CDRAGON_GAME}tft/plugins/gamefeatures/set_19/content/champions/annie/ui/t_19_annie_teamplanner_portrait.png`,
            stats: { hp: 900, ad: 50, as: 0.6, armor: 45, mr: 45, mana: '20/80', range: 1, critChance: 0.25 },
            abilityScaling: [
              { label: 'Shield AP', values: '300 / 350 / 475 / 700' },
              { label: 'Target Dmg', values: '80 / 120 / 180 / 305' },
            ],
            unlocksUnits: [
              {
                id: 'tibbers',
                name: 'Tibbers',
                cost: 3,
                icon: `${CDRAGON_GAME}tft/plugins/gamefeatures/set_19/content/champions/tibbers/ui/t_19_tibbers_teamplanner_portrait.png`,
                reqLevel: null,
                quest: 'Field a 2-star Annie holding 1 item.',
              },
            ],
          }),
          '',
          JSON.stringify({
            type: 'item',
            id: 'adaptive_helm',
            name: 'Adaptive Helm',
            tier: 'combined',
            category: 'AP',
            icon: `${CDRAGON_GAME}tft/plugins/gamefeatures/item_shared/content/item/adaptivehelm/t_adaptivehelm.png`,
            stats: ['+35 Armor/MR (19.2 buff)', '+15 Mana'],
            effect: 'Buffed in Patch 19.2 from 30 -> 35 resists (Radiant 80 -> 85). Reliable mana slam on Malzahar while stacking Baron damage.',
            recipe: ['Negatron Cloak', 'Tear Of The Goddess'],
          }),
          '',
          'Verified against Set 19 Patch 19.2b client data (94 units, 50 traits, 158 items, 391 augments, 32 unlocks) [1][2][3].',
        ].join('\n'),
        citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.mechanics, DEMO_CITATIONS.prismatic],
      },
    ],
  },
  {
    session: {
      id: 'hexline-coach-akali-pivot',
      title: 'Coach: Stage 4-2 K/DA vs True Damage Pivot',
      mode: 'coach',
      created_at: '2026-12-29T11:05:00Z',
    },
    messages: [
      {
        role: 'user',
        content: 'Stage 4-2 · Fast 8 · Rich · Adaptive Helm + Guinsoo components. Should I commit K/DA or True Damage?',
      },
      {
        role: 'assistant',
        content: [
          'Remember that K/DA Akali and True Damage Akali are mutually exclusive unlocks [2]. With Level 7 econ and flexible caster/tempo components, treat this as a branch choice based on your Stage 2-3 trait progress:',
          '',
          'PRIMARY: K/DA Akali (12-Star Unlock Line)',
          'Econ: Hold above 30 gold rolling lightly at 4-2 to hit 12 unique star levels of K/DA (e.g., Lillia 2, Neeko 2, Gragas 2, Evelynn 2, Kai\'Sa 2, Ahri 1, Leona 1).',
          'Items: Adaptive Helm, Jeweled Gauntlet, Bloodthirster',
          'Timing: Unlock K/DA Akali before Stage 4-5; stabilize around Ahri 2 + Leona 2 frontline.',
          'Risk: If True Damage Bling crosses 320 first, K/DA Akali stays locked out for the match.',
          '',
          'OPTION 2: True Damage Akali (320 Bling B-Side Line)',
          'Econ: Push Level 8 on 4-2 only if you already banked >200 True Damage Bling from Stage 2. Pair with Yasuo unlock (7 unique True Damage/Slayer stars at Level 7+).',
          'Items: Bloodthirster, Infinity Edge, Adaptive Helm',
          'Timing: Complete 320 Bling on Stage 4 to pull True Damage Akali into the rightmost shop slot.',
          'Risk: Falling behind on Bling tempo leaves your board weak during Stage 4-3 to 4-6.',
          '',
          'PIVOT FALLBACK',
          'Smeech 7-Cost Jazz Flex: If both Akali unlocks stall, push Level 9 and field 9 non-unique traits simultaneously to unlock Smeech (buffed in Patch 19.2).',
          '',
          'Prismatic Tour note [3]: If holding K/DA Prismatic Tour, commit hard to 21 total K/DA star levels for 4-star ascension rather than splitting traits.',
        ].join('\n'),
        citations: [DEMO_CITATIONS.mechanics, DEMO_CITATIONS.prismatic, DEMO_CITATIONS.cdragon],
      },
    ],
  },
];

export const STARTER_PROMPTS_BY_LANG: Record<UiLang, Record<Mode, string[]>> = {
  en: {
    rag: [
      'Best meta builds for Patch 19.2b',
      'What does Recurve Bow build into?',
      'Malzahar stats, build and Baron unlock',
      'Compare Annie vs Jax post-19.2b',
    ],
    coach: [
      'Stage 4-2 choosing K/DA vs True Damage Akali',
      'Unlock path for Smeech vs Rakan vs Sona',
      'Is Annie/Jax reroll still viable post-19.2b?',
      'Opening Malzahar Composer for Baron Nashor',
    ],
    normal: [
      'How does Hexline guarantee zero-hallucination stats?',
      'Explain Set 19 Champion Unlocks vs standard shops',
      'List all 4 seven-cost headliners in Set 19',
      'Compare all 5 Prismatic Tour quests',
    ],
  },
  vi: {
    rag: [
      'Đội hình meta mạnh nhất Patch 19.2b',
      'Cung Gỗ ghép được những đồ gì?',
      'Malzahar build đồ gì?',
      'Lõi kim cương Prismatic Tour',
    ],
    coach: [
      'Vòng 4-2 nên chọn Akali K/DA hay True Damage?',
      'Cách xoay bài mở Smeech và Baron Nashor',
      'Reroll Annie/Jax còn mạnh sau Patch 19.2b không?',
      'Mở bài Malzahar Nhạc Trưởng sớm nên ghép đồ gì?',
    ],
    normal: [
      'Hexline đảm bảo chỉ số chính xác không bịa đặt thế nào?',
      'Giải thích cơ chế Mở Khóa 32 tướng Mùa 19',
      'Danh sách 4 tướng 7-tiền Mùa 19',
      'So sánh 5 nhiệm vụ Prismatic Tour',
    ],
  },
};

export const STARTER_PROMPTS: Record<Mode, string[]> = STARTER_PROMPTS_BY_LANG.en;

export function getDemoSuggestions(lastMessage: string, lang: UiLang = 'en'): Suggestion[] {
  const low = lastMessage.toLowerCase();
  if (lang === 'vi') {
    if (low.includes('không có trong') || low.includes('aatrox')) {
      return [
        { text: 'Dr. Mundo build đồ gì?', type: 'champion' },
        { text: 'Đội hình meta mạnh nhất Patch 19.2b', type: 'general' },
        { text: 'Malzahar build đồ gì?', type: 'champion' },
      ];
    }
    if (low.includes('comp:') || low.includes('meta')) {
      return [
        { text: 'Malzahar build đồ gì?', type: 'champion' },
        { text: 'Cách mở khóa Sona 7-tiền?', type: 'champion' },
        { text: 'So sánh Annie và Jax', type: 'general' },
      ];
    }
    if (low.includes('cung gỗ') || low.includes('recurve bow')) {
      return [
        { text: 'Mũ Thích Nghi Ánh Sáng', type: 'item' },
        { text: 'Đội hình meta mạnh nhất Patch 19.2b', type: 'general' },
        { text: 'Nước Mắt Nữ Thần ghép gì?', type: 'item' },
      ];
    }
    return [
      { text: 'Đội hình meta mạnh nhất Patch 19.2b', type: 'general' },
      { text: 'Cung Gỗ ghép được những đồ gì?', type: 'item' },
      { text: 'Lõi kim cương Prismatic Tour', type: 'augment' },
    ];
  }

  if (low.includes('not in tft set 19')) {
    return [
      { text: 'What can I build with Dr. Mundo?', type: 'champion' },
      { text: 'Best meta builds for Patch 19.2b', type: 'general' },
      { text: 'Malzahar build and Baron unlock', type: 'champion' },
    ];
  }
  if (low.includes('comp:') || low.includes('tier s') || low.includes('meta snapshot')) {
    return [
      { text: 'Malzahar build and Baron unlock', type: 'champion' },
      { text: 'How to unlock Sona?', type: 'champion' },
      { text: 'Compare Annie vs Jax post-19.2b', type: 'general' },
    ];
  }
  if (low.includes('malzahar')) {
    return [
      { text: 'Baron Nashor 7-cost stats and unlock', type: 'champion' },
      { text: 'Best meta builds for Patch 19.2b', type: 'general' },
      { text: 'Prismatic Tour augments', type: 'augment' },
    ];
  }
  if (low.includes('annie') || low.includes('jax') || low.includes('19.2b')) {
    return [
      { text: 'How to unlock Sona or Smeech 7-cost?', type: 'champion' },
      { text: 'What does Recurve Bow build into?', type: 'item' },
      { text: 'Best meta builds for Patch 19.2b', type: 'general' },
    ];
  }
  return [
    { text: 'Best meta builds for Patch 19.2b', type: 'general' },
    { text: 'What does Recurve Bow build into?', type: 'item' },
    { text: 'How to unlock Sona?', type: 'champion' },
  ];
}
