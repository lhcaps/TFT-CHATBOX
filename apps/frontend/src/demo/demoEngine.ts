import type { Mode } from '../api/types';
import { DEMO_CITATIONS, SET19_META_COMPS } from './demoData';
import {
  SET19_CHAMPIONS,
  SET19_ITEMS,
  SET19_PATCH_DELTAS,
  SET19_PRISMATIC_QUESTS,
  SET19_TRAITS,
  type Set19ChampionRecord,
  type Set19ItemRecord,
  type Set19TraitRecord,
} from './set19Index';

interface DemoResponsePlan {
  text: string;
  citations: Array<typeof DEMO_CITATIONS[keyof typeof DEMO_CITATIONS]>;
}

const SET19_NAME_SET = new Set(SET19_CHAMPIONS.map((c) => normalizeTerm(c.name)));

function normalizeTerm(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s/-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWholeTerm(haystack: string, term: string): boolean {
  if (!term) return false;
  const re = new RegExp(`(^|[^a-z0-9])${escapeRegExp(term)}([^a-z0-9]|$)`, 'i');
  return re.test(haystack);
}

const CHAMP_ALIASES: Record<string, string[]> = {
  baron_nashor: ['baron'],
  dr_mundo: ['mundo'],
  nunu_willump: ['nunu', 'willump'],
  kai_sa: ['kaisa'],
  twisted_fate: ['tf'],
  miss_fortune: ['mf'],
  renata_glasc: ['renata'],
  k_sante: ['ksante'],
  akali_kda: ['kda akali', 'k/da akali', 'akali kda'],
  akali_true_damage: ['true damage akali', 'td akali', 'akali true damage'],
};

function findMatchingChampions(query: string): Set19ChampionRecord[] {
  const norm = normalizeTerm(query);

  // Explicit dual-Akali disambiguation first
  if (hasWholeTerm(norm, 'kda akali') || hasWholeTerm(norm, 'k/da akali') || hasWholeTerm(norm, 'akali kda')) {
    return SET19_CHAMPIONS.filter((c) => c.id === 'akali_kda');
  }
  if (hasWholeTerm(norm, 'true damage akali') || hasWholeTerm(norm, 'td akali') || hasWholeTerm(norm, 'akali true damage')) {
    return SET19_CHAMPIONS.filter((c) => c.id === 'akali_true_damage');
  }

  // Sort longest term first so multi-word names match accurately
  const candidates: Array<{ term: string; champ: Set19ChampionRecord }> = [];
  for (const c of SET19_CHAMPIONS) {
    candidates.push({ term: normalizeTerm(c.displayName), champ: c });
    candidates.push({ term: normalizeTerm(c.name), champ: c });
    const aliases = CHAMP_ALIASES[c.id] ?? [];
    for (const a of aliases) candidates.push({ term: normalizeTerm(a), champ: c });
  }
  candidates.sort((a, b) => b.term.length - a.term.length);

  const found: Set19ChampionRecord[] = [];
  const seenIds = new Set<string>();
  for (const { term, champ } of candidates) {
    if (seenIds.has(champ.id)) continue;
    if (term.length < 2) continue;
    if (hasWholeTerm(norm, term)) {
      found.push(champ);
      seenIds.add(champ.id);
    }
  }
  return found;
}

type Archetype = 'fighter' | 'marksman' | 'mage' | 'assassin' | 'support';

const OUT_OF_SET_CANDIDATES: Array<{ name: string; archetype: Archetype }> = [
  { name: 'Aatrox', archetype: 'fighter' },
  { name: 'Darius', archetype: 'fighter' },
  { name: 'Volibear', archetype: 'fighter' },
  { name: 'Sion', archetype: 'fighter' },
  { name: 'Ornn', archetype: 'fighter' },
  { name: 'Riven', archetype: 'fighter' },
  { name: 'Irelia', archetype: 'fighter' },
  { name: 'Fiora', archetype: 'fighter' },
  { name: 'Sylas', archetype: 'fighter' },
  { name: 'Shen', archetype: 'fighter' },
  { name: 'Pantheon', archetype: 'fighter' },
  { name: 'Warwick', archetype: 'fighter' },
  { name: 'Poppy', archetype: 'fighter' },
  { name: 'Malphite', archetype: 'fighter' },
  { name: 'Nautilus', archetype: 'fighter' },
  { name: 'Sejuani', archetype: 'fighter' },
  { name: 'Hecarim', archetype: 'fighter' },
  { name: 'Kled', archetype: 'fighter' },
  { name: 'Urgot', archetype: 'fighter' },
  { name: 'Trundle', archetype: 'fighter' },
  { name: 'Rammus', archetype: 'fighter' },
  { name: 'Maokai', archetype: 'fighter' },
  { name: 'Cho\'Gath', archetype: 'fighter' },
  { name: 'Tahm Kench', archetype: 'fighter' },
  { name: 'Blitzcrank', archetype: 'fighter' },
  { name: 'Caitlyn', archetype: 'marksman' },
  { name: 'Kalista', archetype: 'marksman' },
  { name: 'Sivir', archetype: 'marksman' },
  { name: 'Twitch', archetype: 'marksman' },
  { name: 'Kog\'Maw', archetype: 'marksman' },
  { name: 'Kindred', archetype: 'marksman' },
  { name: 'Smolder', archetype: 'marksman' },
  { name: 'Nilah', archetype: 'marksman' },
  { name: 'Jayce', archetype: 'marksman' },
  { name: 'Orianna', archetype: 'mage' },
  { name: 'Viktor', archetype: 'mage' },
  { name: 'Azir', archetype: 'mage' },
  { name: 'Ryze', archetype: 'mage' },
  { name: 'Veigar', archetype: 'mage' },
  { name: 'Brand', archetype: 'mage' },
  { name: 'LeBlanc', archetype: 'mage' },
  { name: 'Kassadin', archetype: 'mage' },
  { name: 'Hwei', archetype: 'mage' },
  { name: 'Heimerdinger', archetype: 'mage' },
  { name: 'Aurelion Sol', archetype: 'mage' },
  { name: 'Karma', archetype: 'mage' },
  { name: 'Morgana', archetype: 'mage' },
  { name: 'Zyra', archetype: 'mage' },
  { name: 'Vel\'Koz', archetype: 'mage' },
  { name: 'Cassiopeia', archetype: 'mage' },
  { name: 'Lissandra', archetype: 'mage' },
  { name: 'Anivia', archetype: 'mage' },
  { name: 'Zed', archetype: 'assassin' },
  { name: 'Talon', archetype: 'assassin' },
  { name: 'Shaco', archetype: 'assassin' },
  { name: 'Rengar', archetype: 'assassin' },
  { name: 'Diana', archetype: 'assassin' },
  { name: 'Fizz', archetype: 'assassin' },
  { name: 'Master Yi', archetype: 'assassin' },
  { name: 'Nocturne', archetype: 'assassin' },
  { name: 'Kha\'Zix', archetype: 'assassin' },
  { name: 'Soraka', archetype: 'support' },
  { name: 'Nami', archetype: 'support' },
  { name: 'Milio', archetype: 'support' },
  { name: 'Zilean', archetype: 'support' },
  { name: 'Ivern', archetype: 'support' },
  { name: 'Renekton', archetype: 'fighter' }, // Dynamically excluded below because Renekton IS in Set 19!
];

// Dynamically exclude every real Set 19 champion so zero false out-of-set warnings happen
const VERIFIED_OUT_OF_SET = OUT_OF_SET_CANDIDATES.filter(
  (item) => !SET19_NAME_SET.has(normalizeTerm(item.name)),
);

const ARCHETYPE_ALTERNATIVES: Record<Archetype, Array<{ name: string; why: string }>> = {
  fighter: [
    { name: 'Dr. Mundo', why: '5-cost Manager/Record Mogul tank buffed in Patch 19.2 (65 Armor/MR)' },
    { name: 'Renekton', why: '2-cost Beach Pop/Frontman AD tank scaling max HP with Crocodile Rock' },
    { name: 'Yasuo', why: '4-cost True Damage/Slayer melee fighter carrying into Smeech boards' },
  ],
  marksman: [
    { name: 'Jinx', why: '4-cost Ionic Spark/Hitmaker premier AD carry (unlock at Level 7)' },
    { name: 'Aphelios', why: '5-cost Heartsteel AD carry buffed in Patch 19.2 (Base AD 65)' },
    { name: 'Kai\'Sa', why: '3-cost K/DA/Trickshot tempo carry bridging into K/DA Akali' },
  ],
  mage: [
    { name: 'Malzahar', why: '3-cost Composer/Prodigy engine unlocking 7-cost Baron Nashor' },
    { name: 'Ahri', why: '4-cost K/DA/Choreographer backline AP carry' },
    { name: 'Aurora', why: '4-cost Ionic Spark/Renegade AP flex carry' },
  ],
  assassin: [
    { name: 'Akali (K/DA)', why: '5-cost K/DA AD reaper unlock (12 unique K/DA stars)' },
    { name: 'Evelynn', why: '3-cost K/DA/Renegade AP diver' },
    { name: 'Smeech', why: '7-cost Jazz/Slayer capstone buffed in Patch 19.2' },
  ],
  support: [
    { name: 'Sona', why: '7-cost Untargetable Producer/Collab utility capstone (Level 10)' },
    { name: 'Lulu', why: '2-cost Hyperpop caster unlock' },
    { name: 'Thresh', why: '4-cost Classical utility tank unlock' },
  ],
};

function findOutOfSetChampion(query: string): { name: string; archetype: Archetype } | null {
  const norm = normalizeTerm(query);
  for (const cand of VERIFIED_OUT_OF_SET) {
    if (hasWholeTerm(norm, normalizeTerm(cand.name))) return cand;
  }
  return null;
}

function findMatchingItem(query: string): Set19ItemRecord | null {
  const norm = normalizeTerm(query);
  const sorted = [...SET19_ITEMS].sort((a, b) => b.name.length - a.name.length);
  for (const item of sorted) {
    const t = normalizeTerm(item.name);
    if (t.length >= 4 && hasWholeTerm(norm, t)) return item;
  }
  if (hasWholeTerm(norm, 'd-claw') || hasWholeTerm(norm, 'dclaw')) {
    return SET19_ITEMS.find((i) => i.id === 'dragons_claw') ?? null;
  }
  if (hasWholeTerm(norm, 'nashor')) {
    return SET19_ITEMS.find((i) => i.id === 'nashors_tooth') ?? null;
  }
  return null;
}

function findMatchingTrait(query: string): Set19TraitRecord | null {
  const norm = normalizeTerm(query);
  const sorted = [...SET19_TRAITS].sort((a, b) => b.name.length - a.name.length);
  for (const trait of sorted) {
    const t = normalizeTerm(trait.name);
    if (t.length >= 3 && hasWholeTerm(norm, t)) return trait;
  }
  return null;
}

function recommendItemsForRole(rawRole: string): string[] {
  const r = rawRole.toLowerCase();
  if (r.includes('tank')) return ["Warmog's Armor", 'Steadfast Heart', "Dragon's Claw"];
  if (r === 'apcaster' || r === 'apcarry') return ['Adaptive Helm', 'Jeweled Gauntlet', "Nashor's Tooth"];
  if (r === 'adcarry' || r === 'adcaster') return ["Guinsoo's Rageblade", 'Last Whisper', 'Infinity Edge'];
  if (r.includes('apfighter') || r.includes('apreaper')) return ['Bloodthirster', 'Jeweled Gauntlet', 'Crownguard'];
  if (r.includes('adfighter') || r.includes('adreaper')) return ['Bloodthirster', 'Infinity Edge', "Titan's Resolve"];
  if (r.includes('specialist')) return ['Spear of Shojin', 'Adaptive Helm', 'Morellonomicon'];
  return ['Adaptive Helm', 'Bloodthirster', "Titan's Resolve"];
}

function findTraitPartners(champ: Set19ChampionRecord): string[] {
  const partners = SET19_CHAMPIONS.filter(
    (other) => other.id !== champ.id && other.traits.some((t) => champ.traits.includes(t)),
  );
  // Prioritize higher-cost synergy partners on the same band/class
  partners.sort((a, b) => {
    const sharedA = a.traits.filter((t) => champ.traits.includes(t)).length;
    const sharedB = b.traits.filter((t) => champ.traits.includes(t)).length;
    if (sharedB !== sharedA) return sharedB - sharedA;
    return b.cost - a.cost;
  });
  return partners.slice(0, 4).map((p) => `${p.displayName} (${p.cost}c)`);
}

function buildChampionEntityJson(champ: Set19ChampionRecord): string {
  const payload: Record<string, unknown> = {
    type: 'champion',
    name: champ.displayName,
    cost: champ.cost,
    traits: champ.traits.map((t) => ({ name: t, count: 1 })),
    ability: champ.id === 'sona' ? 'Untargetable Producer (hp: None in client)' : champ.ability,
    role: champ.cardRole,
    stats: {
      hp: champ.stats.hp,
      ad: champ.stats.ad,
      as: champ.stats.as,
      armor: champ.stats.armor,
      mr: champ.stats.mr,
      mana: champ.stats.mana,
      range: champ.stats.range,
    },
  };
  if (champ.unlock) {
    payload.unlock = {
      reqLevel: champ.unlock.reqLevel,
      category: champ.unlock.category,
      quest: champ.unlock.quest,
    };
  }
  return JSON.stringify(payload);
}

function getPatchNotesForChampion(champId: string): string[] {
  const lines: string[] = [];
  for (const patchKey of ['19.2b', '19.2']) {
    const p = SET19_PATCH_DELTAS[patchKey];
    const notes = p?.champions?.[champId];
    if (notes && notes.length > 0) {
      for (const n of notes) lines.push(`Patch ${patchKey}: ${n}`);
    }
  }
  return lines;
}

function formatChampionResponse(champs: Set19ChampionRecord[]): DemoResponsePlan {
  const primary = champs[0];
  const lines: string[] = [];

  if (champs.length > 1) {
    lines.push(
      `Found **${champs.length} Set 19 units** matching your query (from live CommunityDragon client data, Patch 19.2b) [1][2]:`,
    );
  } else {
    lines.push(
      `Verified Set 19 Patch 19.2b profile for **${primary.displayName}** (${primary.cost}-cost, ${primary.role}) [1]:`,
    );
  }

  for (const c of champs.slice(0, 2)) {
    lines.push(buildChampionEntityJson(c));
    const items = recommendItemsForRole(c.role);
    const partners = findTraitPartners(c);
    lines.push(`- **Recommended items:** ${items.map((it) => `\`${it}\``).join(', ')}`);
    if (partners.length > 0) {
      lines.push(`- **Synergy partners:** ${partners.join(', ')}`);
    }
    if (c.unlock) {
      lines.push(`- **Unlock tip:** ${c.unlock.tip}`);
    }
    if (c.id === 'malzahar') {
      lines.push(
        '- **Baron Nashor (7-cost) synergy:** Malzahar\'s **Composer** trait puts Mystical Instruments in your shop. Collect all 5 rarities and have your strongest Malzahar deal **60,000 total damage** to unlock Baron Nashor [2].',
      );
    }
    const patchNotes = getPatchNotesForChampion(c.id);
    if (patchNotes.length > 0) {
      for (const note of patchNotes) lines.push(`- **${note}**`);
    }
  }

  return {
    text: lines.join('\n'),
    citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.mechanics],
  };
}

function isMetaCompQuery(low: string): boolean {
  return (
    low.includes('best') ||
    low.includes('meta') ||
    low.includes('tier') ||
    low.includes('top comp') ||
    low.includes('comps') ||
    /\bcomp\b/.test(low) ||
    low.includes('leo rank') ||
    low.includes('đội hình')
  );
}

function buildDemoReply(message: string, mode: Mode): DemoResponsePlan {
  const low = message.toLowerCase();
  const matchedChamps = findMatchingChampions(message);
  const outOfSet = matchedChamps.length === 0 ? findOutOfSetChampion(message) : null;

  // 0. Coach Mode
  if (mode === 'coach') {
    if (matchedChamps.length > 0) {
      const c = matchedChamps[0];
      const items = recommendItemsForRole(c.role);
      const partners = findTraitPartners(c);
      return {
        text: [
          `Evaluating your Set 19 Patch 19.2b spot around **${c.displayName}** (${c.cost}-cost, ${c.traits.join(' / ')}) [1][2]:`,
          '',
          `PRIMARY: ${c.displayName} Core Line`,
          `Econ: Anchor around ${c.traits[0]} tempo with ${partners.slice(0, 3).join(', ') || 'upgraded frontline'}.`,
          `Items: ${items.join(', ')}`,
          `Timing: ${c.unlock ? `Unlock path (${c.unlock.reqLevel ? `Lvl ${c.unlock.reqLevel}+` : 'Any level'}): ${c.unlock.quest}` : 'Available directly in standard shops.'}`,
          `Risk: Avoid greeding BiS components if below 50 HP on Stage 4.`,
          '',
          'OPTION 2: Baron Nashor / Malzahar Composer Chase',
          'Econ: Buy every Mystical Instrument appearing in shop and itemize Malzahar early for 60,000 dmg.',
          'Items: Adaptive Helm, Jeweled Gauntlet, Nashor\'s Tooth',
          'Timing: Any level unlock once all 5 instrument rarities are collected.',
          'Risk: Missing the 5th instrument delays your capstone spike.',
          '',
          'PIVOT FALLBACK',
          'Smeech 7-Cost Flex: Push Level 9 and activate 9 non-unique traits simultaneously (Patch 19.2 buffed Smeech damage and armor).',
        ].join('\n'),
        citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.mechanics],
      };
    }

    return {
      text: [
        'Evaluating your Set 19 Patch 19.2b spot with exact unlock constraints [1][2]. Options and trade-offs:',
        '',
        'PRIMARY: K/DA Akali (Level 8 Cap)',
        'Econ: Stabilize above 30g on 4-2 and prioritize K/DA pairs toward 12 unique star levels.',
        'Items: Adaptive Helm, Jeweled Gauntlet, Bloodthirster',
        'Timing: Unlock Akali (K/DA) before Stage 4-5; keep True Damage Bling below 320.',
        'Risk: Splitting gold across two Akali paths delays 2-star frontline.',
        '',
        'OPTION 2: Baron Nashor / Malzahar Composer Chase',
        'Econ: Buy every Mystical Instrument appearing in shop and itemize Malzahar early for 60,000 dmg.',
        'Items: Adaptive Helm, Nashor\'s Tooth, Jeweled Gauntlet',
        'Timing: Any level unlock once all 5 instrument rarities are collected.',
        'Risk: Missing the 5th instrument delays your capstone spike.',
        '',
        'PIVOT FALLBACK',
        'Smeech 7-Cost Flex: Push Level 9 and activate 9 non-unique traits simultaneously (Patch 19.2 buffed Smeech damage and armor).',
      ].join('\n'),
      citations: [DEMO_CITATIONS.mechanics, DEMO_CITATIONS.cdragon],
    };
  }

  // 1. Meta / Best Build / Tier List queries (only when no specific champion is named)
  if (matchedChamps.length === 0 && !outOfSet && isMetaCompQuery(low)) {
    return {
      text: [
        'Current **TFT Set 19: Prismatic Tour (Patch 19.2b)** meta snapshot (4 grounded reference comps) [1][2]:',
        '',
        ...SET19_META_COMPS.join('\n\n').split('\n'),
      ].join('\n'),
      citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.mechanics],
    };
  }

  // 2. Exact Set 19 Champion Lookup (all 94 units, incl. Renekton, Malzahar, Sona, Baron Nashor, dual Akali)
  if (matchedChamps.length > 0) {
    // Special case: generic "7-cost" / "seven" query listing all 4 headliners if no single unit requested
    if (
      matchedChamps.length === 1 &&
      (low.includes('7-cost') || low.includes('seven')) &&
      low.includes('all')
    ) {
      return formatSevenCosts();
    }
    return formatChampionResponse(matchedChamps);
  }

  // 3. Out-of-Set Champion Detection (never dumps Annie/Jax!)
  if (outOfSet) {
    const alts = ARCHETYPE_ALTERNATIVES[outOfSet.archetype];
    return {
      text: [
        `**${outOfSet.name}** is not in **TFT Set 19: Prismatic Tour** (Patch 19.2b, 94 champions) [1].`,
        '',
        `Try one of these similar Set 19 **${outOfSet.archetype}** units instead:`,
        ...alts.map((a) => `- **${a.name}:** ${a.why}.`),
      ].join('\n'),
      citations: [DEMO_CITATIONS.cdragon],
    };
  }

  // 4a. Prismatic Tour Quests
  if (low.includes('prismatic')) {
    const lines = [
      'Set 19: Prismatic Tour has **5 Prismatic Tour Quests** triggered by choosing their Prismatic Augment [3]:',
      ...SET19_PRISMATIC_QUESTS.map(
        (q, i) => `${i + 1}. **${q.band}** (${q.difficulty}): ${q.requirement} Reward: ${q.reward}`,
      ),
    ];
    return {
      text: lines.join('\n'),
      citations: [DEMO_CITATIONS.prismatic, DEMO_CITATIONS.mechanics],
    };
  }

  // 4b. Exact Combined Item Lookup (all 52 items)
  const matchedItem = findMatchingItem(message);
  if (matchedItem) {
    const itemPatch = SET19_PATCH_DELTAS['19.2']?.items?.[matchedItem.id] ?? [];
    const json = JSON.stringify({
      type: 'item',
      name: matchedItem.name,
      category: matchedItem.category,
      stats: matchedItem.stats,
      effect: matchedItem.effect,
      recipe: matchedItem.recipe,
    });
    const lines = [
      `Set 19 combined item lookup for **${matchedItem.name}** [1]:`,
      json,
      ...(itemPatch.map((p) => `- **Patch 19.2:** ${p}`)),
    ];
    return {
      text: lines.join('\n'),
      citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.prismatic],
    };
  }

  // 4c. Exact Trait Lookup (all 50 traits)
  const matchedTrait = findMatchingTrait(message);
  if (matchedTrait) {
    const units = SET19_CHAMPIONS
      .filter((c) => c.traits.includes(matchedTrait.name))
      .sort((a, b) => a.cost - b.cost)
      .map((c) => `${c.displayName} (${c.cost}c)`);
    const json = JSON.stringify({
      type: 'trait',
      name: matchedTrait.name,
      count: matchedTrait.breakpoints[0] ?? 1,
      bonus: matchedTrait.summary || `Breakpoints: ${matchedTrait.breakpoints.join('/')}`,
    });
    return {
      text: [
        `Set 19 **${matchedTrait.category}** trait lookup (${matchedTrait.breakpoints.join('/')}) [1]:`,
        json,
        ...(units.length > 0 ? [`- **Units (${units.length}):** ${units.join(', ')}`] : []),
      ].join('\n'),
      citations: [DEMO_CITATIONS.cdragon],
    };
  }

  // 4d. 7-cost headliners / Unlock overview
  if (low.includes('7-cost') || low.includes('seven') || low.includes('unlock')) {
    return formatSevenCosts();
  }

  // 4e. Generic Patch 19.2 / 19.2b summary
  if (low.includes('patch') || low.includes('19.2') || low.includes('hotfix') || low.includes('nerf') || low.includes('buff')) {
    const p192b = SET19_PATCH_DELTAS['19.2b'];
    const p192 = SET19_PATCH_DELTAS['19.2'];
    const lines = [
      `Verified **Patch 19.2b** (${p192b.date}, ${p192b.type}): ${p192b.summary} [1][2]`,
      '- **Annie (2-cost):** Shield AP nerfed `325/375/525 -> 300/350/475` (4-star `700`).',
      '- **Jax (2-cost):** Empowered attack AP nerfed `200/300/480 -> 190/285/450` (4-star `765`).',
      '',
      `Previous **Patch 19.2** (${p192.date}) highlights:`,
      '- **Item buffs:** Adaptive Helm resists `30 -> 35`, Dragon\'s Claw heal `6% -> 9%`, Nashor\'s Tooth AS `10% -> 15%`, Steadfast Heart HP `250 -> 300`.',
      '- **5-cost / 7-cost buffs:** Aphelios AD `60 -> 65`, Dr. Mundo ARM/MR `60 -> 65`, Nunu Disco casts `6 -> 5`, Smeech damage and armor buffed.',
    ];
    return {
      text: lines.join('\n'),
      citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.mechanics],
    };
  }

  // 4f. Generic item buffs summary
  if (low.includes('item')) {
    return {
      text: [
        'Patch 19.2 item buffs (unchanged in 19.2b hotfix) [2][3]:',
        JSON.stringify({
          type: 'item',
          name: 'Adaptive Helm',
          category: 'AP',
          stats: ['+35 Armor/MR', '+15 Mana'],
          effect: 'Resists buffed 30 -> 35 (Radiant 80 -> 85).',
          recipe: ['Negatron Cloak', 'Tear of the Goddess'],
        }),
        '- **Dragon\'s Claw:** Max HP regen ratio buffed `6% -> 9%`.',
        '- **Nashor\'s Tooth:** Attack Speed buffed `10% -> 15%`.',
        '- **Steadfast Heart:** Health buffed `250 -> 300`.',
      ].join('\n'),
      citations: [DEMO_CITATIONS.prismatic, DEMO_CITATIONS.mechanics],
    };
  }

  // 5. Architecture / Hexline questions in Normal mode
  if (
    mode === 'normal' &&
    (low.includes('hexline') || low.includes('hallucination') || low.includes('overlay') || low.includes('architecture'))
  ) {
    return {
      text: [
        'Hexline combines three layers for zero-hallucination Set 19 answers:',
        '1. **Official Client Data (CommunityDragon):** Exact raw stats for all 94 champions, 50 traits, 52 combined items, and 391 augments.',
        '2. **Structured Mechanics Overlay:** 32 Champion Unlocks, 5 Prismatic Tour Quests, and Patch 19.2/19.2b buff/nerf ledger.',
        '3. **Graph-First Routing + RRF Hybrid Search:** Exact entity stats are injected from NetworkX before RAG chunks so local `qwen3:4b` never guesses numbers.',
      ].join('\n'),
      citations: [],
    };
  }

  // 6. Honest General Sandbox Fallback (NEVER dump unrelated Annie/Jax cards!)
  return {
    text: [
      'I am running in **DEMO mode** using an offline Set 19 lookup engine (**94 champions**, **50 traits**, **52 combined items**, **32 unlocks**, and **Patch 19.2b meta comps**). I did not match a specific Set 19 entity or topic in that message.',
      '',
      'Try asking about:',
      '- **Meta comps:** `Best meta builds for Patch 19.2b`',
      '- **Any Set 19 unit:** `What can I build with Malzahar?` or `What can I build with Renekton?`',
      '- **Unlocks & Quests:** `How to unlock Sona?` or `Compare all 5 Prismatic Tour quests`',
      '',
      'Switch the top-right toggle to **LOCAL** to connect your live Ollama (`qwen3:4b`) + Supabase `pgvector` backend for open-ended reasoning.',
    ].join('\n'),
    citations: [],
  };
}

function formatSevenCosts(): DemoResponsePlan {
  const baron = SET19_CHAMPIONS.find((c) => c.id === 'baron_nashor');
  const sona = SET19_CHAMPIONS.find((c) => c.id === 'sona');
  const rakan = SET19_CHAMPIONS.find((c) => c.id === 'rakan');
  const smeech = SET19_CHAMPIONS.find((c) => c.id === 'smeech');
  const lines = [
    'Set 19 features **4 seven-cost headliners** (all start locked among the 32 Champion Unlocks) [1][2]:',
    ...(baron ? [buildChampionEntityJson(baron)] : []),
    ...(sona ? [buildChampionEntityJson(sona)] : []),
    ...(rakan ? [`- **Rakan (7-cost):** Req. Level ${rakan.unlock?.reqLevel ?? 8}+, ${rakan.unlock?.quest ?? ''} (HP ${rakan.stats.hp}, AD ${rakan.stats.ad}, AS ${rakan.stats.as}, ARM/MR ${rakan.stats.armor}/${rakan.stats.mr}, Mana ${rakan.stats.mana}, Range ${rakan.stats.range}).`] : []),
    ...(smeech ? [`- **Smeech (7-cost):** Req. Level ${smeech.unlock?.reqLevel ?? 9}+, ${smeech.unlock?.quest ?? ''} (HP ${smeech.stats.hp}, AD ${smeech.stats.ad}, AS ${smeech.stats.as}, ARM/MR ${smeech.stats.armor}/${smeech.stats.mr}, Mana ${smeech.stats.mana}, Range ${smeech.stats.range}).`] : []),
  ];
  return {
    text: lines.join('\n'),
    citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.mechanics],
  };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const id = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(id);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function streamDemoChat(
  opts: { message: string; mode: Mode; signal?: AbortSignal },
  handlers: {
    onToken: (token: string) => void;
    onCitationStart: (citation: { id: string; source: string; heading: string }) => void;
    onCitationProgress: (citation: { id: string; text_preview: string }) => void;
    onCitationEnd: (citation: { id: string; text: string; score: number; source: string; heading: string }) => void;
    onDone: (usage: Record<string, number>) => void;
    onError: (err: Error) => void;
  },
): Promise<void> {
  const plan = buildDemoReply(opts.message, opts.mode);
  const revealed = new Set<string>();

  try {
    for (const cit of plan.citations) {
      handlers.onCitationStart({ id: cit.id, source: cit.source, heading: cit.heading });
    }
    await sleep(140, opts.signal);

    // Preserve every character (never drop dense JSON strings without spaces)
    // and emit entity JSON lines atomically so cards never tear mid-stream.
    const chunks: string[] = [];
    for (const part of plan.text.split(/(\n+)/)) {
      if (!part) continue;
      if (part.startsWith('\n') || part.trimStart().startsWith('{"type":')) {
        chunks.push(part);
      } else {
        for (let i = 0; i < part.length; i += 22) {
          chunks.push(part.slice(i, i + 22));
        }
      }
    }
    let acc = '';
    for (const chunk of chunks) {
      await sleep(14, opts.signal);
      acc += chunk;
      plan.citations.forEach((cit, idx) => {
        if (!revealed.has(cit.id) && acc.includes(`[${idx + 1}]`)) {
          revealed.add(cit.id);
          handlers.onCitationProgress({ id: cit.id, text_preview: cit.text.slice(0, 100) });
        }
      });
      handlers.onToken(chunk);
    }

    for (const cit of plan.citations) {
      handlers.onCitationEnd(cit);
    }

    handlers.onDone({
      prompt_tokens: Math.max(40, opts.message.length * 2),
      completion_tokens: Math.max(80, Math.round(plan.text.length / 4)),
      total_tokens: Math.max(120, opts.message.length * 2 + Math.round(plan.text.length / 4)),
    });
  } catch (err) {
    handlers.onError(err as Error);
  }
}
