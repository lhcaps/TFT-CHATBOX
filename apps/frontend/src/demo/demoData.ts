import type { Citation, MessageOut, Mode, Session, Suggestion } from '../api/types';

export interface DemoSessionBundle {
  session: Session;
  messages: MessageOut[];
}

export const DEMO_SNAPSHOT_LABEL = 'Set 19 · Patch 19.2b (Snapshot)';

export const SET19_META_COMPS: string[] = [
  [
    '### Comp: K/DA Akali & Ahri (Level 8 Cap)',
    '**Tier:** S | **Top4:** 59.4% | **Avg Place:** 3.82',
    '**Carry:** Akali (K/DA)',
    '**Items:** [Bloodthirster] [Infinity Edge] [Adaptive Helm]',
    '**Units:** Lillia, Neeko, Gragas, Evelynn, Kai\'Sa, Ahri, Leona, Akali (K/DA)',
    '**Traits:** K/DA (7), Bodyguard (2)',
  ].join('\n'),
  [
    '### Comp: Malzahar Composer -> Baron Nashor 7-Cost',
    '**Tier:** S | **Top4:** 56.8% | **Avg Place:** 3.94',
    '**Carry:** Baron Nashor',
    '**Items:** [Adaptive Helm] [Jeweled Gauntlet] [Nashor\'s Tooth]',
    '**Units:** Malzahar, Dr. Mundo, Leona, Alistar, Neeko, Lux, Baron Nashor',
    '**Traits:** One Monster Band (1), Composer (1), Prodigy (2)',
  ].join('\n'),
  [
    '### Comp: True Damage B-Side / Smeech Flex',
    '**Tier:** A | **Top4:** 53.2% | **Avg Place:** 4.18',
    '**Carry:** Smeech',
    '**Items:** [Bloodthirster] [Titan\'s Resolve] [Steadfast Heart]',
    '**Units:** Kennen, Qiyana, Ekko, Senna, Yasuo, Akali (True Damage), Smeech',
    '**Traits:** True Damage (5), Slayer (2), Jazz (1)',
  ].join('\n'),
  [
    '### Comp: Ionic Spark Jinx & Annie Tempo',
    '**Tier:** A | **Top4:** 51.9% | **Avg Place:** 4.26',
    '**Carry:** Jinx',
    '**Items:** [Guinsoo\'s Rageblade] [Last Whisper] [Infinity Edge]',
    '**Units:** Elise, Yunara, Annie, Lux, Tibbers, Aurora, Jinx, Shyvana',
    '**Traits:** Ionic Spark (7), Frontman (2), Bodyguard (2)',
  ].join('\n'),
];

export const DEMO_CITATIONS: Record<string, Citation> = {
  cdragon: {
    id: 'cit-1',
    source: 'tft_set19_patch19_2b_data_pack.json',
    heading: 'CommunityDragon > Set 19 Prismatic Tour (94 Units)',
    text: 'Official client data parsed for Set 19: 94 champions (15x1c, 18x2c, 16x3c, 22x4c, 19x5c, 4x7c). Baron Nashor: HP 2500, AD 140, AS 0.55, Armor 80, MR 80, Mana 80/120, Range 2. Annie: HP 900, AD 50, AS 0.60, Armor 45, MR 45, Mana 20/80, ShieldAP 300/350/475 (4*: 700). Jax: Empowered APDamage 190/285/450, EDM Laser 42/63/100.',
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
          '{"type": "champion", "name": "Baron Nashor", "cost": 7, "traits": [{"name": "One Monster Band", "count": 1}], "ability": "Assemble the Ensemble (650/1000/3000 AP + 550/825/2475 AD)", "role": "carry", "stats": {"hp": 2500, "ad": 140, "as": 0.55, "armor": 80, "mr": 80, "mana": "80/120", "range": 2}, "unlock": {"reqLevel": null, "category": "Trait / Star-level", "quest": "Collect all 5 Mystical Instruments via Malzahar\'s Composer trait and have your strongest Malzahar deal 60,000 total damage."}}',
          '',
          '{"type": "champion", "name": "Annie", "cost": 2, "traits": [{"name": "Ionic Spark", "count": 3}, {"name": "Arcanist", "count": 2}, {"name": "Juggernaut", "count": 2}], "ability": "We DID Start the Fire (Shield 300/350/475 AP post-19.2b)", "role": "tank", "stats": {"hp": 900, "ad": 50, "as": 0.6, "armor": 45, "mr": 45, "mana": "20/80", "range": 1}}',
          '',
          '{"type": "item", "name": "Adaptive Helm", "category": "AP", "stats": ["+35 Armor/MR (19.2 buff)", "+15 Mana"], "effect": "Buffed in Patch 19.2 from 30 -> 35 resists (Radiant 80 -> 85). Reliable mana slam on Malzahar while stacking Baron damage.", "recipe": ["Negatron Cloak", "Tear of the Goddess"]}',
          '',
          'Verified against Set 19 Patch 19.2b client data (94 units, 50 traits, 32 Champion Unlocks, 5 Prismatic Tour Quests) [1][2][3].',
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
        content: '[fast8] I am Level 7 at 4-1 with 46 gold, Adaptive Helm + Guinsoo components, and neither Akali is unlocked yet. Should I commit K/DA or True Damage?',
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

export const STARTER_PROMPTS: Record<Mode, string[]> = {
  rag: [
    'Patch 19.2b nerfs for Annie and Jax exact stats',
    'Baron Nashor 7-cost stats and unlock quest',
    'Compare all 5 Prismatic Tour quests',
    'Patch 19.2 item buffs (Adaptive Helm, D-Claw, Nashor)',
  ],
  coach: [
    '[fast8] 46g at 4-1 choosing K/DA vs True Damage Akali',
    '[lategame] Unlock path for Smeech vs Rakan vs Sona',
    '[hyperoll] Is Annie/Jax reroll still viable post-19.2b?',
    '[1star] Opening Malzahar Composer for Baron Nashor',
  ],
  normal: [
    'How does Hexline guarantee zero-hallucination stats?',
    'Explain Set 19 Champion Unlocks vs standard shops',
    'Why does Hexline avoid in-game overlays?',
    'List the 4 seven-cost headliners in Set 19',
  ],
};

export function getDemoSuggestions(lastMessage: string): Suggestion[] {
  const low = lastMessage.toLowerCase();
  if (low.includes('not in tft set 19')) {
    return [
      { text: 'What can I build with Dr. Mundo?', type: 'champion' },
      { text: 'Best meta builds for Patch 19.2b', type: 'general' },
      { text: 'What can I build with Malzahar?', type: 'champion' },
    ];
  }
  if (low.includes('comp:') || low.includes('tier s') || low.includes('meta snapshot')) {
    return [
      { text: 'What can I build with Malzahar?', type: 'champion' },
      { text: 'How to unlock Sona?', type: 'champion' },
      { text: 'Patch 19.2b nerfs to Annie and Jax', type: 'general' },
    ];
  }
  if (low.includes('malzahar')) {
    return [
      { text: 'Baron Nashor 7-cost stats and unlock', type: 'champion' },
      { text: 'Best meta builds for Patch 19.2b', type: 'general' },
      { text: 'Compare all 5 Prismatic Tour quests', type: 'trait' },
    ];
  }
  if (low.includes('sona')) {
    return [
      { text: 'How to unlock Rakan or Smeech?', type: 'champion' },
      { text: 'Best meta builds for Patch 19.2b', type: 'general' },
      { text: 'Patch 19.2 item buffs summary', type: 'item' },
    ];
  }
  if (low.includes('renekton')) {
    return [
      { text: 'Best meta builds for Patch 19.2b', type: 'general' },
      { text: 'What can I build with Malzahar?', type: 'champion' },
      { text: 'Patch 19.2 item buffs summary', type: 'item' },
    ];
  }
  if (low.includes('annie') || low.includes('jax') || low.includes('19.2b')) {
    return [
      { text: 'How to unlock Sona or Smeech 7-cost?', type: 'champion' },
      { text: 'Best meta builds for Patch 19.2b', type: 'general' },
      { text: 'Patch 19.2 item buffs summary', type: 'item' },
    ];
  }
  if (low.includes('baron') || low.includes('unlock') || low.includes('7-cost')) {
    return [
      { text: 'What can I build with Malzahar?', type: 'champion' },
      { text: 'Compare all 5 Prismatic Tour quests', type: 'trait' },
      { text: 'Best meta builds for Patch 19.2b', type: 'general' },
    ];
  }
  return [
    { text: 'Best meta builds for Patch 19.2b', type: 'general' },
    { text: 'What can I build with Malzahar?', type: 'champion' },
    { text: 'How to unlock Sona?', type: 'champion' },
  ];
}
