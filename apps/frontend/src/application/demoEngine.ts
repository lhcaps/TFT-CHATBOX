import type { CoachSpotState } from '../domain/entities/chat';
import type { Mode, UiLang } from '../domain/entities/tft';
import {
  DEMO_CITATIONS,
  SET19_META_COMP_DEFS,
  formatMetaCompMarkdown,
  type MetaCompDef,
} from './demoData';
import { smartSearch } from '../domain/rules/smartSearch';
import { formatEncyclopediaMarkdown, searchEncyclopedia } from '../domain/rules/tftEncyclopedia';
import {
  loadSet19FullData,
  type Set19AugmentFull,
  type Set19ChampionFull,
  type Set19FullData,
  type Set19ItemFull,
  type Set19TraitFull,
} from '../infrastructure/loaders/set19FullLoader';

interface DemoResponsePlan {
  text: string;
  citations: Array<typeof DEMO_CITATIONS[keyof typeof DEMO_CITATIONS]>;
}

/** Strip Vietnamese diacritics & normalize spacing/punctuation for resilient bilingual matching. */
export function normalizeQuery(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s/-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const VI_DIACRITIC_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const VI_KEYWORDS = [
  'doi hinh',
  'tuong',
  'trang bi',
  'ghep',
  'mo khoa',
  'loi',
  'manh',
  'so sanh',
  'chi so',
  'cap nhat',
  'xoay bai',
  'xep doi hinh',
  'cung go',
  'nuoc mat',
  'gay qua kho',
  'mu thich nghi',
  'anh sang',
  'kim cuong',
  'phap su',
  'anh hung',
  'build do',
  'do gi',
  'nhung do',
  'manh nhat',
  'cach mo',
  'co nen',
  'nen choi',
  'hay khong',
  'kiem b',
  'dai khong lo',
  'ao choang',
  'giap luoi',
  'gang dau tap',
  'xeng vang',
  'chao vang',
];

export function detectLang(query: string, uiLang: UiLang = 'en'): UiLang {
  if (VI_DIACRITIC_RE.test(query)) return 'vi';
  const norm = normalizeQuery(query);
  if (VI_KEYWORDS.some((kw) => norm.includes(kw))) return 'vi';
  return uiLang;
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

function findMatchingChampions(norm: string, data: Set19FullData): Set19ChampionFull[] {
  if (hasWholeTerm(norm, 'kda akali') || hasWholeTerm(norm, 'k/da akali') || hasWholeTerm(norm, 'akali kda')) {
    return data.champions.filter((c) => c.id === 'akali_kda');
  }
  if (hasWholeTerm(norm, 'true damage akali') || hasWholeTerm(norm, 'td akali') || hasWholeTerm(norm, 'akali true damage')) {
    return data.champions.filter((c) => c.id === 'akali_true_damage');
  }

  const candidates: Array<{ term: string; champ: Set19ChampionFull }> = [];
  for (const c of data.champions) {
    candidates.push({ term: normalizeQuery(c.displayName), champ: c });
    candidates.push({ term: normalizeQuery(c.name), champ: c });
    const vn = normalizeQuery(c.viName);
    if (vn && vn !== normalizeQuery(c.name)) {
      candidates.push({ term: vn, champ: c });
    }
    for (const a of CHAMP_ALIASES[c.id] ?? []) {
      candidates.push({ term: normalizeQuery(a), champ: c });
    }
  }
  candidates.sort((a, b) => b.term.length - a.term.length);

  const found: Set19ChampionFull[] = [];
  const seen = new Set<string>();
  for (const { term, champ } of candidates) {
    if (seen.has(champ.id) || term.length < 2) continue;
    // Guard against matching "baron" when user only wrote "nashor's tooth"
    if (term === 'baron' && norm.includes('nashors tooth')) continue;
    if (hasWholeTerm(norm, term)) {
      found.push(champ);
      seen.add(champ.id);
    }
  }
  return found;
}

function findMatchingItems(norm: string, data: Set19FullData): Set19ItemFull[] {
  const candidates: Array<{ term: string; item: Set19ItemFull; exactLen: number }> = [];
  for (const it of data.items) {
    const en = normalizeQuery(it.name);
    const vi = normalizeQuery(it.viName);
    if (en.length >= 4) candidates.push({ term: en, item: it, exactLen: en.length });
    if (vi.length >= 4 && vi !== en) candidates.push({ term: vi, item: it, exactLen: vi.length });
  }
  // Common English & Vietnamese item shorthands
  const aliases: Array<[string, string]> = [
    ['d-claw', 'dragon_s_claw'],
    ['dclaw', 'dragon_s_claw'],
    ['vuot rong', 'dragon_s_claw'],
    ['ragblade', 'guinsoo_s_rageblade'],
    ['rageblade', 'guinsoo_s_rageblade'],
    ['cuong dao', 'guinsoo_s_rageblade'],
    ['nanh nashor', 'nashor_s_tooth'],
    ['nashors', 'nashor_s_tooth'],
    ['giap mau', 'warmog_s_armor'],
    ['mu thich nghi anh sang', 'radiant_adaptive_helm'],
    ['mu thich nghi', 'adaptive_helm'],
    ['vo cuc kiem', 'infinity_edge'],
    ['huyet kiem', 'bloodthirster'],
    ['gang bao thach', 'jeweled_gauntlet'],
    ['mu phu thuy', 'rabadon_s_deathcap'],
    ['cung go', 'recurve_bow'],
    ['nuoc mat', 'tear_of_the_goddess'],
    ['gay qua kho', 'needlessly_large_rod'],
    ['kiem bf', 'b_f_sword'],
    ['kiem b f', 'b_f_sword'],
    ['ao choang bac', 'negatron_cloak'],
    ['dai khong lo', 'giant_s_belt'],
    ['giap luoi', 'chain_vest'],
    ['gang dau tap', 'sparring_gloves'],
    ['xeng vang', 'spatula'],
    ['chao vang', 'frying_pan'],
  ];
  for (const [alias, id] of aliases) {
    const found = data.items.find((i) => i.id === id);
    if (found) candidates.push({ term: alias, item: found, exactLen: alias.length });
  }

  // Prefer longer matches (so "Mũ Thích Nghi Ánh Sáng" beats "Mũ Thích Nghi")
  candidates.sort((a, b) => b.exactLen - a.exactLen);

  const out: Set19ItemFull[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (seen.has(c.item.id)) continue;
    if (hasWholeTerm(norm, c.term)) {
      out.push(c.item);
      seen.add(c.item.id);
    }
  }
  return out;
}

function findMatchingTraits(norm: string, data: Set19FullData): Set19TraitFull[] {
  const candidates: Array<{ term: string; trait: Set19TraitFull }> = [];
  for (const t of data.traits) {
    const en = normalizeQuery(t.name);
    const vi = normalizeQuery(t.viName);
    if (en.length >= 3) candidates.push({ term: en, trait: t });
    if (vi.length >= 3 && vi !== en) candidates.push({ term: vi, trait: t });
  }
  candidates.sort((a, b) => b.term.length - a.term.length);
  const out: Set19TraitFull[] = [];
  const seen = new Set<string>();
  for (const { term, trait } of candidates) {
    if (seen.has(trait.id)) continue;
    if (hasWholeTerm(norm, term)) {
      out.push(trait);
      seen.add(trait.id);
    }
  }
  return out;
}

function findMatchingAugments(norm: string, data: Set19FullData): Set19AugmentFull[] {
  if (norm.includes('prismatic tour') || (norm.includes('kim cuong') && (norm.includes('loi') || norm.includes('tour') || norm.includes('augment')))) {
    return data.augments.filter((a) => a.isPrismaticTour).slice(0, 6);
  }
  if (norm.includes('hero augment') || norm.includes('loi anh hung') || norm.includes('loi tuong')) {
    return data.augments.filter((a) => a.isHero).slice(0, 6);
  }
  const scored: Array<{ aug: Set19AugmentFull; score: number }> = [];
  for (const a of data.augments) {
    const en = normalizeQuery(a.name);
    const vi = normalizeQuery(a.viName);
    if (en.length >= 5 && hasWholeTerm(norm, en)) {
      scored.push({ aug: a, score: 100 + en.length });
    } else if (vi.length >= 5 && hasWholeTerm(norm, vi)) {
      scored.push({ aug: a, score: 100 + vi.length });
    }
  }
  if (scored.length > 0) {
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 6).map((s) => s.aug);
  }
  // Category search when user asks specifically for augments/lõi
  if (norm.includes('augment') || hasWholeTerm(norm, 'loi')) {
    const tokens = norm.split(' ').filter((w) => w.length >= 3 && !['loi', 'augment', 'augments', 'kim', 'cuong', 'vang', 'bac', 'tim', 'cho', 'xem', 'tim'].includes(w));
    if (tokens.length === 0) return data.augments.filter((a) => a.isPrismaticTour || a.isHero).slice(0, 6);
    const fuzzy = data.augments.filter((a) => {
      const hay = `${normalizeQuery(a.name)} ${normalizeQuery(a.viName)} ${normalizeQuery(a.desc)} ${normalizeQuery(a.viDesc)}`;
      return tokens.every((tk) => hay.includes(tk));
    });
    return fuzzy.slice(0, 6);
  }
  return [];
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
  { name: 'Urgot', archetype: 'fighter' },
  { name: 'Trundle', archetype: 'fighter' },
  { name: 'Maokai', archetype: 'fighter' },
  { name: "Cho'Gath", archetype: 'fighter' },
  { name: 'Tahm Kench', archetype: 'fighter' },
  { name: 'Blitzcrank', archetype: 'fighter' },
  { name: 'Caitlyn', archetype: 'marksman' },
  { name: 'Kalista', archetype: 'marksman' },
  { name: 'Sivir', archetype: 'marksman' },
  { name: 'Twitch', archetype: 'marksman' },
  { name: "Kog'Maw", archetype: 'marksman' },
  { name: 'Kindred', archetype: 'marksman' },
  { name: 'Smolder', archetype: 'marksman' },
  { name: 'Orianna', archetype: 'mage' },
  { name: 'Viktor', archetype: 'mage' },
  { name: 'Azir', archetype: 'mage' },
  { name: 'Ryze', archetype: 'mage' },
  { name: 'Veigar', archetype: 'mage' },
  { name: 'Brand', archetype: 'mage' },
  { name: 'LeBlanc', archetype: 'mage' },
  { name: 'Hwei', archetype: 'mage' },
  { name: 'Heimerdinger', archetype: 'mage' },
  { name: 'Karma', archetype: 'mage' },
  { name: 'Morgana', archetype: 'mage' },
  { name: 'Zyra', archetype: 'mage' },
  { name: 'Zed', archetype: 'assassin' },
  { name: 'Talon', archetype: 'assassin' },
  { name: 'Shaco', archetype: 'assassin' },
  { name: 'Rengar', archetype: 'assassin' },
  { name: 'Diana', archetype: 'assassin' },
  { name: 'Fizz', archetype: 'assassin' },
  { name: 'Master Yi', archetype: 'assassin' },
  { name: 'Soraka', archetype: 'support' },
  { name: 'Nami', archetype: 'support' },
  { name: 'Milio', archetype: 'support' },
  { name: 'Zilean', archetype: 'support' },
];

const ARCHETYPE_ALTS: Record<Archetype, Array<{ name: string; en: string; vi: string }>> = {
  fighter: [
    { name: 'Dr. Mundo', en: '5-cost tank buffed in Patch 19.2 (65 ARM/MR).', vi: 'Đỡ đòn 5-tiền được buff ở 19.2 (65 Giáp/Kháng phép).' },
    { name: 'Renekton', en: '2-cost Beach Pop/Frontman AD tank scaling max HP.', vi: 'Đỡ đòn 2-tiền Beach Pop/Frontman tăng Máu tối đa.' },
    { name: 'Yasuo', en: '4-cost True Damage/Slayer fighter bridging into Smeech.', vi: 'Đấu sĩ 4-tiền True Damage/Slayer xoay lên Smeech.' },
  ],
  marksman: [
    { name: 'Jinx', en: '4-cost Ionic Spark/Hitmaker premier AD carry (Lv7 unlock).', vi: 'Xạ thủ 4-tiền Ionic Spark/Hitmaker (mở khóa ở Cấp 7).' },
    { name: 'Aphelios', en: '5-cost Heartsteel AD carry buffed in 19.2 (AD 65).', vi: 'Chủ lực AD 5-tiền Heartsteel được buff 19.2 (AD 65).' },
    { name: "Kai'Sa", en: '3-cost K/DA/Trickshot tempo carry.', vi: 'Chủ lực 3-tiền K/DA/Trickshot giữ nhịp giữa trận.' },
  ],
  mage: [
    { name: 'Malzahar', en: '3-cost Composer unlocking 7-cost Baron Nashor.', vi: 'Nhạc Trưởng 3-tiền mở khóa Baron Nashor 7-tiền.' },
    { name: 'Ahri', en: '4-cost K/DA/Choreographer backline AP carry.', vi: 'Chủ lực phép 4-tiền K/DA/Choreographer.' },
    { name: 'Aurora', en: '4-cost Ionic Spark/Renegade AP flex carry.', vi: 'Pháp sư 4-tiền Ionic Spark/Renegade linh hoạt.' },
  ],
  assassin: [
    { name: 'Akali (K/DA)', en: '5-cost K/DA AD reaper (12 unique K/DA stars).', vi: 'Sát thủ 5-tiền K/DA (12 cấp sao K/DA độc nhất).' },
    { name: 'Evelynn', en: '3-cost K/DA/Renegade AP diver.', vi: 'Đấu sĩ phép 3-tiền K/DA/Renegade.' },
    { name: 'Smeech', en: '7-cost Jazz/Slayer capstone buffed in 19.2.', vi: 'Tướng 7-tiền Jazz/Slayer được buff ở 19.2.' },
  ],
  support: [
    { name: 'Sona', en: '7-cost Untargetable Producer (Level 10 Collab unlock).', vi: 'Producer 7-tiền không bị chọn mục tiêu (Cấp 10 Collab).' },
    { name: 'Lulu', en: '2-cost Hyperpop caster unlock.', vi: 'Pháp sư hỗ trợ 2-tiền Hyperpop.' },
    { name: 'Thresh', en: '4-cost Classical utility tank unlock.', vi: 'Đỡ đòn khống chế 4-tiền Classical.' },
  ],
};

function findOutOfSetChampion(norm: string, data: Set19FullData): { name: string; archetype: Archetype } | null {
  const realNames = new Set(data.champions.map((c) => normalizeQuery(c.name)));
  for (const cand of OUT_OF_SET_CANDIDATES) {
    const cn = normalizeQuery(cand.name);
    if (realNames.has(cn)) continue;
    if (hasWholeTerm(norm, cn)) return cand;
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

function buildChampionEntityJson(c: Set19ChampionFull, lang: UiLang): string {
  const name = lang === 'vi' ? c.viName : c.displayName;
  const traits = (lang === 'vi' ? c.viTraits : c.traits).map((t) => ({ name: t, count: 1 }));
  const payload: Record<string, unknown> = {
    type: 'champion',
    id: c.id,
    name,
    cost: c.cost,
    traits,
    ability: lang === 'vi'
      ? (c.abilityViDesc ? `${c.abilityViName}: ${c.abilityViDesc.slice(0, 140)}` : c.abilitySummary)
      : (c.abilityDesc ? `${c.abilityName}: ${c.abilityDesc.slice(0, 140)}` : c.abilitySummary),
    role: c.cardRole,
    rawRole: c.role,
    icon: c.icon,
    stats: {
      hp: c.stats.hp,
      ad: c.stats.ad,
      as: c.stats.as,
      armor: c.stats.armor,
      mr: c.stats.mr,
      mana: c.stats.mana,
      range: c.stats.range,
      critChance: c.stats.critChance,
    },
    abilityScaling: c.abilityScaling,
  };
  if (c.specialNote || c.specialNoteVi) {
    payload.specialNote = lang === 'vi' ? c.specialNoteVi : c.specialNote;
  }
  if (c.unlock) {
    payload.unlock = {
      reqLevel: c.unlock.reqLevel,
      category: c.unlock.category,
      quest: lang === 'vi' ? c.unlock.questVi : c.unlock.quest,
    };
  }
  if (c.unlocksUnits && c.unlocksUnits.length > 0) {
    payload.unlocksUnits = c.unlocksUnits.map((u) => ({
      id: u.id,
      name: lang === 'vi' ? u.viName : u.name,
      cost: u.cost,
      icon: u.icon,
      reqLevel: u.reqLevel,
      quest: lang === 'vi' ? u.questVi : u.quest,
    }));
  }
  return JSON.stringify(payload);
}

function buildItemEntityJson(it: Set19ItemFull, lang: UiLang, data: Set19FullData): string {
  const bestHolders = data.champions
    .filter((c) => {
      if (it.category === 'Tank') return c.cardRole === 'tank';
      if (it.category === 'AP') return c.role.toLowerCase().startsWith('ap');
      if (it.category === 'AD') return c.role.toLowerCase().startsWith('ad') && c.cardRole === 'carry';
      return c.cost >= 4;
    })
    .sort((a, b) => b.cost - a.cost)
    .slice(0, 3)
    .map((c) => (lang === 'vi' ? c.viName : c.displayName));

  const payload: Record<string, unknown> = {
    type: 'item',
    id: it.id,
    name: lang === 'vi' ? it.viName : it.name,
    tier: it.tier,
    category: it.category,
    icon: it.icon,
    stats: it.stats,
    effect: (lang === 'vi' ? it.viDesc || it.desc : it.desc).slice(0, 220),
    recipe: lang === 'vi' ? it.viRecipe : it.recipe,
    bestHolders,
  };
  if (it.crafts && it.crafts.length > 0) {
    payload.crafts = it.crafts.map((cr) => ({
      id: cr.id,
      name: lang === 'vi' ? cr.viName : cr.name,
      tier: cr.tier,
      partnerName: lang === 'vi' ? cr.partnerViName : cr.partnerName,
      icon: cr.icon,
    }));
  }
  return JSON.stringify(payload);
}

function buildTraitEntityJson(t: Set19TraitFull, lang: UiLang): string {
  return JSON.stringify({
    type: 'trait',
    id: t.id,
    name: lang === 'vi' ? t.viName : t.name,
    category: t.category,
    icon: t.icon,
    count: t.breakpoints[0] ?? 1,
    breakpoints: t.breakpoints,
    bonus: (lang === 'vi' ? t.viDesc || t.desc : t.desc).slice(0, 200),
    effects: t.effects.map((e) => ({ minUnits: e.minUnits, text: lang === 'vi' ? e.textVi : e.textEn })),
    units: t.units.map((u) => ({ id: u.id, name: lang === 'vi' ? u.viName : u.name, cost: u.cost, icon: u.icon })),
  });
}

function buildAugmentEntityJson(a: Set19AugmentFull, lang: UiLang): string {
  return JSON.stringify({
    type: 'augment',
    id: a.id,
    name: lang === 'vi' ? a.viName : a.name,
    tier: a.tier,
    icon: a.icon,
    isHero: a.isHero,
    isPrismaticTour: a.isPrismaticTour,
    effect: (lang === 'vi' ? a.viDesc || a.desc : a.desc).slice(0, 240),
  });
}

function getPatchNotesForChampion(champId: string, data: Set19FullData): string[] {
  const lines: string[] = [];
  for (const key of ['19.2b', '19.2']) {
    const notes = data.patchDeltas[key]?.champions?.[champId];
    if (notes) {
      for (const n of notes) lines.push(`Patch ${key}: ${n}`);
    }
  }
  return lines;
}

function getPatchNotesForItem(itemId: string, data: Set19FullData): string[] {
  const lines: string[] = [];
  const baseId = itemId.replace(/^radiant_/, '');
  const altId = baseId.replace(/_s_/g, 's_');
  const candidates = baseId === altId ? [baseId] : [baseId, altId];
  for (const key of ['19.2b', '19.2']) {
    const itemsMap = data.patchDeltas[key]?.items;
    if (!itemsMap) continue;
    for (const cid of candidates) {
      const notes = itemsMap[cid];
      if (notes) {
        for (const n of notes) lines.push(`Patch ${key}: ${n}`);
      }
    }
  }
  return lines;
}

function findTraitPartners(champ: Set19ChampionFull, data: Set19FullData, lang: UiLang): string[] {
  const partners = data.champions.filter(
    (other) => other.id !== champ.id && other.traits.some((t) => champ.traits.includes(t)),
  );
  partners.sort((a, b) => {
    const sa = a.traits.filter((t) => champ.traits.includes(t)).length;
    const sb = b.traits.filter((t) => champ.traits.includes(t)).length;
    return sb !== sa ? sb - sa : b.cost - a.cost;
  });
  return partners.slice(0, 4).map((p) => `${lang === 'vi' ? p.viName : p.displayName} (${p.cost}g)`);
}

function formatChampionComparison(a: Set19ChampionFull, b: Set19ChampionFull, lang: UiLang, data: Set19FullData): DemoResponsePlan {
  const aName = lang === 'vi' ? a.viName : a.displayName;
  const bName = lang === 'vi' ? b.viName : b.displayName;
  const header = lang === 'vi'
    ? `So sánh chỉ số **${aName}** (${a.cost}-tiền) và **${bName}** (${b.cost}-tiền) tại Patch 19.2b [1][2]:`
    : `Side-by-side Patch 19.2b comparison: **${aName}** (${a.cost}g) vs **${bName}** (${b.cost}g) [1][2]:`;

  const lines = [
    header,
    `- **HP:** ${aName} \`${a.stats.hp ?? 'Special'}\` vs ${bName} \`${b.stats.hp ?? 'Special'}\``,
    `- **AD / AS:** ${aName} \`${a.stats.ad} / ${a.stats.as}\` vs ${bName} \`${b.stats.ad} / ${b.stats.as}\``,
    `- **ARM / MR:** ${aName} \`${a.stats.armor}/${a.stats.mr}\` vs ${bName} \`${b.stats.armor}/${b.stats.mr}\``,
    `- **Mana / Range:** ${aName} \`${a.stats.mana} · R${a.stats.range}\` vs ${bName} \`${b.stats.mana} · R${b.stats.range}\``,
    `- **Role:** ${aName} \`${a.role}\` vs ${bName} \`${b.role}\``,
    buildChampionEntityJson(a, lang),
    buildChampionEntityJson(b, lang),
  ];

  const pA = getPatchNotesForChampion(a.id, data);
  const pB = getPatchNotesForChampion(b.id, data);
  if (pA.length || pB.length) {
    lines.push(lang === 'vi' ? '**Biến động Patch 19.2/19.2b:**' : '**Patch 19.2/19.2b changes:**');
    for (const n of pA) lines.push(`- **${aName}:** ${n}`);
    for (const n of pB) lines.push(`- **${bName}:** ${n}`);
  }

  return { text: lines.join('\n'), citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.mechanics] };
}

/** Deterministic Coach Spot Scorer shared by Demo engine & Builder handoff. */
export function evaluateCoachSpot(
  spot: CoachSpotState,
  boardUnitIds: string[],
  lang: UiLang,
  data: Set19FullData,
): DemoResponsePlan {
  const bagSet = new Set(spot.components);
  const boardSet = new Set(boardUnitIds);

  const scored: Array<{ comp: MetaCompDef; score: number; craftable: string[]; overlap: number }> = SET19_META_COMP_DEFS.map((comp) => {
    let score = comp.tier === 'S' ? 28 : comp.tier === 'A' ? 22 : 16;

    // Board overlap from Builder
    const overlap = comp.unitIds.filter((id) => boardSet.has(id)).length;
    score += overlap * 12;

    // Playstyle & Stage fit
    if (comp.tags.includes(spot.playstyle)) score += 16;
    if (spot.stage === '5-1' && comp.tags.includes('cap7')) score += 12;
    if (spot.stage === '2-1' && comp.tags.includes('reroll')) score += 10;
    if (spot.stage === '4-2' && comp.tags.includes('fast8')) score += 8;

    // Tempo adjustments
    if (spot.tempo === 'low_hp') {
      if (comp.tags.includes('fast8') || comp.tags.includes('flex')) score += 10;
      if (comp.tags.includes('cap7')) score -= 8;
    } else if (spot.tempo === 'rich' && comp.tags.includes('cap7')) {
      score += 14;
    } else if (spot.tempo === 'contested' && comp.id === 'true_damage_smeech') {
      score += 14;
    } else if (spot.tempo === 'win' && comp.tags.includes('fast8')) {
      score += 8;
    } else if (spot.tempo === 'loss' && comp.tags.includes('cap7')) {
      score += 6;
    }

    // Component matching against exact item recipes in Set 19 JSON
    const craftable: string[] = [];
    for (const itemId of comp.carryItemIds) {
      const it = data.items.find((x) => x.id === itemId);
      if (!it || it.componentIds.length !== 2) continue;
      if (bagSet.has(it.componentIds[0]) && bagSet.has(it.componentIds[1])) {
        craftable.push(lang === 'vi' ? it.viName : it.name);
        score += 14;
      } else if (bagSet.has(it.componentIds[0]) || bagSet.has(it.componentIds[1])) {
        score += 4;
      }
    }

    return { comp, score, craftable, overlap };
  });

  scored.sort((a, b) => b.score - a.score);
  const top1 = scored[0];
  const top2 = scored[1];
  const pivot = scored[2];

  const compLabels = spot.components
    .map((id) => {
      const it = data.items.find((x) => x.id === id);
      return it ? (lang === 'vi' ? it.viName : it.name) : id;
    })
    .join(', ');

  const slamHint =
    top1.craftable.length > 0
      ? (lang === 'vi'
          ? `Ghép ngay (Slam): ${top1.craftable.join(', ')} để giữ máu và nhịp bài.`
          : `Immediate slam: ${top1.craftable.join(', ')} matches your exact components.`)
      : (lang === 'vi'
          ? 'Chưa đủ cặp BiS: ưu tiên giữ mảnh linh hoạt (Đai / Nước Mắt / Cung) qua vòng đi chợ.'
          : 'Hold / flex: no exact carry pair yet; prioritize Belt, Tear, or Bow on carousel.');

  const contestedNote =
    spot.tempo === 'contested'
      ? (lang === 'vi'
          ? 'Vì bàn đang bị tranh (Contested), ưu tiên xoay sang nhánh ít người chơi ở dòng Pivot Fallback.'
          : 'Lobby contested: prioritize the uncontested Pivot Fallback if copies stall on roll-down.')
      : slamHint;

  const intro = lang === 'vi'
    ? `Đánh giá spot **Vòng ${spot.stage}** · Nhịp: \`${spot.tempo}\` · Lối chơi: \`${spot.playstyle}\`${boardUnitIds.length ? ` · Đội hình nhập: **${boardUnitIds.length} tướng**` : ''}${compLabels ? ` · Mảnh: ${compLabels}` : ''} [1][2]:`
    : `Spot evaluation for **Stage ${spot.stage}** · Tempo: \`${spot.tempo}\` · Plan: \`${spot.playstyle}\`${boardUnitIds.length ? ` · Imported board: **${boardUnitIds.length} units**` : ''}${compLabels ? ` · Bag: ${compLabels}` : ''} [1][2]:`;

  const lines = [
    intro,
    '',
    `PRIMARY: ${lang === 'vi' ? top1.comp.viName : top1.comp.name}`,
    `Econ: ${lang === 'vi' ? top1.comp.econVi : top1.comp.econEn}${top1.overlap > 0 ? (lang === 'vi' ? ` (Trùng ${top1.overlap} tướng đang có.)` : ` (Matches ${top1.overlap} fielded unit(s).)`) : ''}`,
    `Items: ${top1.comp.carryItemNames.join(', ')}`,
    `Timing: ${lang === 'vi' ? top1.comp.timingVi : top1.comp.timingEn}`,
    `Risk: ${lang === 'vi' ? top1.comp.riskVi : top1.comp.riskEn}`,
    '',
    `OPTION 2: ${lang === 'vi' ? top2.comp.viName : top2.comp.name}`,
    `Econ: ${lang === 'vi' ? top2.comp.econVi : top2.comp.econEn}`,
    `Items: ${top2.comp.carryItemNames.join(', ')}`,
    `Timing: ${lang === 'vi' ? top2.comp.timingVi : top2.comp.timingEn}`,
    `Risk: ${lang === 'vi' ? top2.comp.riskVi : top2.comp.riskEn}`,
    '',
    'PIVOT FALLBACK',
    `${lang === 'vi' ? pivot.comp.viName : pivot.comp.name}: ${lang === 'vi' ? pivot.comp.timingVi : pivot.comp.timingEn}`,
    '',
    contestedNote,
  ];

  return {
    text: lines.join('\n'),
    citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.mechanics],
  };
}

function isCompareIntent(norm: string): boolean {
  return (
    hasWholeTerm(norm, 'vs') ||
    norm.includes('so sanh') ||
    norm.includes('compare') ||
    hasWholeTerm(norm, 'hay')
  );
}

function isMetaCompQuery(norm: string): boolean {
  return (
    norm.includes('best') ||
    norm.includes('meta') ||
    norm.includes('tier') ||
    norm.includes('top comp') ||
    norm.includes('doi hinh') ||
    norm.includes('leo rank') ||
    hasWholeTerm(norm, 'comp') ||
    hasWholeTerm(norm, 'comps')
  );
}

function buildDemoReply(
  message: string,
  mode: Mode,
  data: Set19FullData,
  uiLang: UiLang = 'en',
  coachSpot?: CoachSpotState,
  importedBoardIds?: string[],
): DemoResponsePlan {
  const lang = detectLang(message, uiLang);
  const norm = normalizeQuery(message);
  const matchedChamps = findMatchingChampions(norm, data);
  const matchedItems = findMatchingItems(norm, data);
  const matchedTraits = findMatchingTraits(norm, data);
  const matchedAugments = findMatchingAugments(norm, data);

  // Coach mode: use structured spot scorer when coachSpot provided or no specific entity query
  if (mode === 'coach') {
    if (coachSpot) {
      return evaluateCoachSpot(coachSpot, importedBoardIds ?? [], lang, data);
    }
    const inferredSpot: CoachSpotState = {
      stage: norm.includes('2-1') ? '2-1' : norm.includes('3-2') ? '3-2' : norm.includes('5-1') ? '5-1' : '4-2',
      tempo: norm.includes('contested') || norm.includes('tranh') ? 'contested' : norm.includes('low') || norm.includes('yeu') ? 'low_hp' : norm.includes('rich') || norm.includes('giau') ? 'rich' : 'win',
      playstyle: norm.includes('reroll') || norm.includes('hyperoll') ? 'reroll' : norm.includes('cap') || norm.includes('baron') || norm.includes('sona') ? 'cap7' : norm.includes('flex') ? 'flex' : 'fast8',
      components: [],
    };
    return evaluateCoachSpot(inferredSpot, importedBoardIds ?? [], lang, data);
  }

  // 0. Challenger Fundamentals Encyclopedia (Set 1-19 timeless principles)
  const isEncyclopediaQuery =
    norm.startsWith('guide ') ||
    norm.startsWith('cam nang') ||
    norm.includes('luat 30') ||
    norm.includes('30g rule') ||
    norm.includes('30 vang') ||
    norm.includes('chon 3 loi') ||
    norm.includes('cach chon loi') ||
    norm.includes('3 loi') ||
    norm.includes('kinh te chuoi') ||
    norm.includes('30 hp') ||
    norm.includes('top 4') ||
    norm.includes('rolldown') ||
    norm.includes('fundamental') ||
    norm.includes('encyclopedia') ||
    norm.includes('thach dau') ||
    norm.includes('challenger') ||
    hasWholeTerm(norm, 'vn2') ||
    norm.includes('vn2 kr') ||
    norm.includes('kr vn2');
  if (isEncyclopediaQuery) {
    const chapters = searchEncyclopedia(message, lang);
    if (chapters.length > 0) {
      return {
        text: formatEncyclopediaMarkdown(chapters, lang),
        citations: [
          {
            id: 'encyclopedia-fundamentals',
            source: 'Hexline Challenger Fundamentals (Set 1-19)',
            heading: lang === 'vi' ? 'Nguyên lý chiến thuật nền tảng' : 'Timeless Tactical Principles',
            text: lang === 'vi'
              ? 'Tổng hợp nguyên lý kinh tế, lên cấp, chọn 3 lõi và xếp bài (không giả lập winrate Match-V1).'
              : 'Synthesized economy, leveling, augment balance, and positioning fundamentals (no fabricated Match-V1 winrates).',
            score: 1.0,
          },
        ],
      };
    }
  }

  // 1. Champion Comparison (2+ units matched with compare trigger)
  if (matchedChamps.length >= 2 && isCompareIntent(norm)) {
    return formatChampionComparison(matchedChamps[0], matchedChamps[1], lang, data);
  }

  // 2. Meta / Best Comps (when no specific unit/item/augment queried)
  if (isMetaCompQuery(norm) && matchedChamps.length === 0 && matchedItems.length === 0 && matchedAugments.length === 0) {
    const header = lang === 'vi'
      ? 'Tổng hợp **4 đội hình meta Set 19: Prismatic Tour (Patch 19.2b)** (bấm `Open in Builder` trên thẻ để xếp bàn ngay) [1][2]:'
      : 'Current **TFT Set 19: Prismatic Tour (Patch 19.2b)** meta snapshot (click `Open in Builder` to load directly into the planner) [1][2]:';
    return {
      text: [
        header,
        '',
        ...SET19_META_COMP_DEFS.map((c) => formatMetaCompMarkdown(c, lang)).join('\n\n').split('\n'),
      ].join('\n'),
      citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.mechanics],
    };
  }

  // 3. Component Reverse Crafting (e.g. "Cung Gỗ ghép được những đồ gì?", "what does recurve bow build")
  const matchedComponent = matchedItems.find((i) => i.tier === 'component');
  const longerNonComponent = matchedItems.find((i) => i.tier !== 'component');
  if (matchedComponent && !longerNonComponent) {
    const craftCount = matchedComponent.crafts?.length ?? 0;
    const header = lang === 'vi'
      ? `**${matchedComponent.viName}** (${matchedComponent.name}) ghép được **${craftCount} trang bị** (đồ lớn & Ấn) trong Mùa 19 [1]:`
      : `**${matchedComponent.name}** crafts into **${craftCount} Set 19 items** (combined & emblems) [1]:`;
    return {
      text: [header, buildItemEntityJson(matchedComponent, lang, data)].join('\n'),
      citations: [DEMO_CITATIONS.cdragon],
    };
  }

  // 4. Specific Non-Component Item Lookup BEFORE champion alias collision (e.g. "Mũ Thích Nghi Ánh Sáng", "Nashor's Tooth")
  const exactLongItem = matchedItems.find(
    (i) => i.tier !== 'component' && (normalizeQuery(i.name).split(' ').length >= 2 || normalizeQuery(i.viName).split(' ').length >= 2),
  );
  if (exactLongItem && (norm.includes('anh sang') || norm.includes('radiant') || norm.includes('tao tac') || norm.includes('artifact') || norm.includes('emblem') || hasWholeTerm(norm, 'an') || matchedChamps.length === 0 || exactLongItem.id === 'nashors_tooth')) {
    const patchNotes = getPatchNotesForItem(exactLongItem.id, data);
    const tierLabel = exactLongItem.tier.charAt(0).toUpperCase() + exactLongItem.tier.slice(1);
    const header = lang === 'vi'
      ? `Thông tin trang bị **${tierLabel}** · **${exactLongItem.viName}** (${exactLongItem.name}) [1]:`
      : `Set 19 **${tierLabel}** item lookup for **${exactLongItem.name}** [1]:`;
    return {
      text: [
        header,
        buildItemEntityJson(exactLongItem, lang, data),
        ...patchNotes.map((n) => `- **${n}**`),
      ].join('\n'),
      citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.prismatic],
    };
  }

  // 5. Augment Lookup (explicit augment / Prismatic Tour / Hero augment queries)
  if (matchedAugments.length > 0 && (matchedChamps.length === 0 || norm.includes('augment') || hasWholeTerm(norm, 'loi') || norm.includes('prismatic'))) {
    const header = lang === 'vi'
      ? `Tìm thấy **${matchedAugments.length} Lõi Công Nghệ** phù hợp trong 391 lõi Mùa 19 [1]:`
      : `Found **${matchedAugments.length} matching augment(s)** from the 391 Set 19 pool [1]:`;
    return {
      text: [header, ...matchedAugments.map((a) => buildAugmentEntityJson(a, lang))].join('\n'),
      citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.prismatic],
    };
  }

  // 6. Champion Deep Dive & Build (all 94 units EN/VI)
  if (matchedChamps.length > 0) {
    const primary = matchedChamps[0];
    const pName = lang === 'vi' ? primary.viName : primary.displayName;
    const header = lang === 'vi'
      ? `Hồ sơ chi tiết Set 19 Patch 19.2b cho **${pName}** (${primary.cost}-tiền, ${primary.role}) [1]:`
      : `Verified Set 19 Patch 19.2b profile for **${pName}** (${primary.cost}-cost, ${primary.role}) [1]:`;

    const lines = [header];
    for (const c of matchedChamps.slice(0, 2)) {
      lines.push(buildChampionEntityJson(c, lang));
      const recItems = recommendItemsForRole(c.role);
      const partners = findTraitPartners(c, data, lang);
      lines.push(
        lang === 'vi'
          ? `- **Trang bị đề xuất:** ${recItems.map((it) => `\`${it}\``).join(', ')}`
          : `- **Recommended items:** ${recItems.map((it) => `\`${it}\``).join(', ')}`,
      );
      if (partners.length > 0) {
        lines.push(
          lang === 'vi'
            ? `- **Tướng phối hợp tốt:** ${partners.join(', ')}`
            : `- **Synergy partners:** ${partners.join(', ')}`,
        );
      }
      if (c.unlock) {
        lines.push(`- **${lang === 'vi' ? 'Mẹo mở khóa' : 'Unlock tip'}:** ${lang === 'vi' ? c.unlock.tipVi : c.unlock.tip}`);
      }
      if (c.unlocksUnits && c.unlocksUnits.length > 0) {
        const list = c.unlocksUnits.map((u) => `**${lang === 'vi' ? u.viName : u.name}** (${u.cost}g)`).join(', ');
        lines.push(
          lang === 'vi'
            ? `- **Tướng mở khóa liên quan:** ${c.viName} là điều kiện mở khóa cho ${list} [2].`
            : `- **Catalyst unlocks:** ${c.displayName} is required to unlock ${list} [2].`,
        );
      }
      for (const note of getPatchNotesForChampion(c.id, data)) {
        lines.push(`- **${note}**`);
      }
    }
    return { text: lines.join('\n'), citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.mechanics] };
  }

  // 7. Remaining Item Lookup (all 158 items)
  if (matchedItems.length > 0) {
    const it = matchedItems[0];
    const patchNotes = getPatchNotesForItem(it.id, data);
    const tierLabel = it.tier.charAt(0).toUpperCase() + it.tier.slice(1);
    const header = lang === 'vi'
      ? `Tra cứu trang bị **${tierLabel}** · **${it.viName}** (${it.name}) [1]:`
      : `Set 19 **${tierLabel}** item lookup for **${it.name}** [1]:`;
    return {
      text: [
        header,
        buildItemEntityJson(it, lang, data),
        ...patchNotes.map((n) => `- **${n}**`),
      ].join('\n'),
      citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.prismatic],
    };
  }

  // 8. Trait Lookup (all 50 traits EN/VI)
  if (matchedTraits.length > 0) {
    const t = matchedTraits[0];
    const header = lang === 'vi'
      ? `Tộc/Hệ **${t.viName}** (${t.name} · ${t.category} · mốc ${t.breakpoints.join('/')}) [1]:`
      : `Set 19 **${t.category}** trait lookup: **${t.name}** (${t.breakpoints.join('/')}) [1]:`;
    const lines = [header, buildTraitEntityJson(t, lang)];
    if (t.id === 'ionic_spark') {
      lines.push(
        lang === 'vi'
          ? '*Lưu ý: **Ionic Spark** đồng thời là tên một tộc Band và một trang bị ghép (Gậy Quá Khổ + Áo Choàng Bạc).*'
          : '*Note: **Ionic Spark** is both a Band trait and a craftable item (Rod + Cloak).*',
      );
    }
    return { text: lines.join('\n'), citations: [DEMO_CITATIONS.cdragon] };
  }

  // 9. Out-of-Set Champion Detection (e.g. Aatrox)
  const outOfSet = findOutOfSetChampion(norm, data);
  if (outOfSet) {
    const alts = ARCHETYPE_ALTS[outOfSet.archetype];
    const header = lang === 'vi'
      ? `**${outOfSet.name}** không có trong **TFT Mùa 19: Prismatic Tour** (Patch 19.2b, 94 tướng) [1].`
      : `**${outOfSet.name}** is not in **TFT Set 19: Prismatic Tour** (Patch 19.2b, 94 champions) [1].`;
    const sub = lang === 'vi'
      ? `Bạn có thể thử một số tướng **${outOfSet.archetype}** tương tự trong Mùa 19:`
      : `Try one of these similar Set 19 **${outOfSet.archetype}** units instead:`;
    return {
      text: [header, '', sub, ...alts.map((a) => `- **${a.name}:** ${lang === 'vi' ? a.vi : a.en}`)].join('\n'),
      citations: [DEMO_CITATIONS.cdragon],
    };
  }

  // 10. Unlock Guide, Prismatic Quests & Patch 19.2/19.2b Diff
  if (norm.includes('prismatic')) {
    const header = lang === 'vi'
      ? 'Set 19 có **5 nhiệm vụ Prismatic Tour** (kích hoạt khi chọn Lõi Kim Cương tương ứng) [3]:'
      : 'Set 19 has **5 Prismatic Tour Quests** triggered by choosing their Prismatic Augment [3]:';
    return {
      text: [
        header,
        ...data.prismaticQuests.map(
          (q, i) => `${i + 1}. **${q.band}** (${q.difficulty}): ${lang === 'vi' ? q.requirementVi : q.requirement} ${lang === 'vi' ? 'Phần thưởng' : 'Reward'}: ${lang === 'vi' ? q.rewardVi : q.reward}`,
        ),
      ].join('\n'),
      citations: [DEMO_CITATIONS.prismatic, DEMO_CITATIONS.mechanics],
    };
  }

  if (norm.includes('7-cost') || norm.includes('7 tien') || norm.includes('seven') || norm.includes('unlock') || norm.includes('mo khoa')) {
    return formatSevenCosts(data, lang);
  }

  if (norm.includes('patch') || norm.includes('19.2') || norm.includes('hotfix') || norm.includes('nerf') || norm.includes('buff') || norm.includes('cap nhat')) {
    const p192b = data.patchDeltas['19.2b'];
    const p192 = data.patchDeltas['19.2'];
    const lines = lang === 'vi'
      ? [
          `**Patch 19.2b** (${p192b.date}, hotfix): chỉ giảm sức mạnh đúng 2 tướng 2-tiền [1][2]:`,
          '- **Annie (2g):** Giáp kỹ năng giảm `325/375/525 -> 300/350/475` (4★: `700`).',
          '- **Jax (2g):** Sát thương đòn cường hóa giảm `200/300/480 -> 190/285/450` (4★: `765`).',
          '',
          `Tóm tắt **Patch 19.2** (${p192.date}):`,
          '- **Buff đồ:** Mũ Thích Nghi kháng `30 -> 35`, Vuốt Rồng hồi `6% -> 9%`, Nanh Nashor tốc đánh `10% -> 15%`, Trái Tim Kiên Định máu `250 -> 300`.',
          '- **Buff tướng 5g/7g:** Aphelios AD `60 -> 65`, Dr. Mundo Giáp/KP `60 -> 65`, Nunu giảm cast Disco `6 -> 5`, Smeech tăng sát thương & giáp.',
        ]
      : [
          `Verified **Patch 19.2b** (${p192b.date}, ${p192b.type}): ${p192b.summary} [1][2]`,
          '- **Annie (2-cost):** Shield AP nerfed `325/375/525 -> 300/350/475` (4-star `700`).',
          '- **Jax (2-cost):** Empowered attack AP nerfed `200/300/480 -> 190/285/450` (4-star `765`).',
          '',
          `Previous **Patch 19.2** (${p192.date}) highlights:`,
          "- **Item buffs:** Adaptive Helm resists `30 -> 35`, Dragon's Claw heal `6% -> 9%`, Nashor's Tooth AS `10% -> 15%`, Steadfast Heart HP `250 -> 300`.",
          '- **5-cost / 7-cost buffs:** Aphelios AD `60 -> 65`, Dr. Mundo ARM/MR `60 -> 65`, Nunu Disco casts `6 -> 5`, Smeech damage and armor buffed.',
        ];
    return { text: lines.join('\n'), citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.mechanics] };
  }

  // 11. Smart Fuzzy Fallback for short typo/alias queries (e.g. "malzaha", "guinsso", "hedg fund")
  if (norm.length >= 4 && norm.split(' ').length <= 4) {
    const fuzzyChamp = smartSearch(
      message,
      data.champions,
      (c) => ({ id: c.id, names: [c.displayName, c.viName, c.name] }),
      1,
    );
    if (fuzzyChamp.length > 0) {
      const c = fuzzyChamp[0];
      const header = lang === 'vi'
        ? `Kết quả gần đúng cho **${c.viName}** (${c.cost}g) [1]:`
        : `Closest Set 19 match: **${c.displayName}** (${c.cost}g) [1]:`;
      return { text: [header, buildChampionEntityJson(c, lang)].join('\n'), citations: [DEMO_CITATIONS.cdragon] };
    }
    const fuzzyItem = smartSearch(
      message,
      data.items,
      (it) => ({ id: it.id, names: [it.name, it.viName] }),
      1,
    );
    if (fuzzyItem.length > 0) {
      const it = fuzzyItem[0];
      const header = lang === 'vi'
        ? `Kết quả gần đúng cho trang bị **${it.viName}** (${it.name}) [1]:`
        : `Closest Set 19 item match: **${it.name}** [1]:`;
      return { text: [header, buildItemEntityJson(it, lang, data)].join('\n'), citations: [DEMO_CITATIONS.cdragon] };
    }
    const fuzzyAug = smartSearch(
      message,
      data.augments,
      (a) => ({ id: a.id, names: [a.name, a.viName] }),
      1,
    );
    if (fuzzyAug.length > 0) {
      const a = fuzzyAug[0];
      const header = lang === 'vi'
        ? `Kết quả gần đúng cho lõi **${a.viName}** (${a.name}, ${a.tier}) [1]:`
        : `Closest Set 19 augment match: **${a.name}** (${a.tier}) [1]:`;
      return {
        text: `${header}\n- ${lang === 'vi' ? (a.viDesc || a.desc) : a.desc}`,
        citations: [DEMO_CITATIONS.cdragon],
      };
    }
  }

  // Honest localized Sandbox Fallback
  return {
    text: lang === 'vi'
      ? [
          'Tôi đang chạy ở chế độ **DEMO offline** với dữ liệu Set 19 đầy đủ (**94 tướng**, **50 tộc/hệ**, **158 trang bị**, **391 lõi công nghệ**, **32 nhiệm vụ mở khóa**). Tôi chưa nhận diện được thực thể Set 19 nào trong câu hỏi này.',
          '',
          'Hãy thử hỏi:',
          '- `Đội hình meta mạnh nhất Patch 19.2b`',
          '- `Cung Gỗ ghép được những đồ gì?`',
          '- `Malzahar build đồ gì?` hoặc `so sánh Annie và Jax`',
          '',
          'Chuyển sang **LOCAL** ở góc trên bên phải nếu bạn muốn kết nối Ollama (`qwen3:4b`) + Supabase `pgvector`.',
        ].join('\n')
      : [
          'Running in **DEMO offline mode** backed by the full Set 19 bilingual index (**94 champions**, **50 traits**, **158 items**, **391 augments**, **32 unlocks**). No matching Set 19 entity was found in that message.',
          '',
          'Try asking:',
          '- `Best meta builds for Patch 19.2b`',
          '- `What does Recurve Bow build into?`',
          '- `Malzahar stats and Baron unlock` or `Compare Annie vs Jax`',
          '',
          'Switch to **LOCAL** at the top-right to connect your live Ollama (`qwen3:4b`) + Supabase `pgvector` backend.',
        ].join('\n'),
    citations: [],
  };
}

function formatSevenCosts(data: Set19FullData, lang: UiLang): DemoResponsePlan {
  const seven = data.champions.filter((c) => c.cost === 7);
  const header = lang === 'vi'
    ? 'Mùa 19 có **4 tướng 7-tiền** (cả 4 đều thuộc nhóm 32 tướng phải Mở Khóa) [1][2]:'
    : 'Set 19 features **4 seven-cost headliners** (all start locked among the 32 Champion Unlocks) [1][2]:';
  const lines = [header, ...seven.map((c) => buildChampionEntityJson(c, lang))];
  return { text: lines.join('\n'), citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.mechanics] };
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
  opts: {
    message: string;
    mode: Mode;
    lang?: UiLang;
    coachSpot?: CoachSpotState;
    importedBoardIds?: string[];
    signal?: AbortSignal;
  },
  handlers: {
    onToken: (token: string) => void;
    onCitationStart: (citation: { id: string; source: string; heading: string }) => void;
    onCitationProgress: (citation: { id: string; text_preview: string }) => void;
    onCitationEnd: (citation: { id: string; text: string; score: number; source: string; heading: string }) => void;
    onDone: (usage: Record<string, number>) => void;
    onError: (err: Error) => void;
  },
): Promise<void> {
  try {
    const data = await loadSet19FullData();
    const plan = buildDemoReply(opts.message, opts.mode, data, opts.lang ?? 'en', opts.coachSpot, opts.importedBoardIds);
    const revealed = new Set<string>();

    for (const cit of plan.citations) {
      handlers.onCitationStart({ id: cit.id, source: cit.source, heading: cit.heading });
    }
    await sleep(100, opts.signal);

    // Emit entity JSON lines atomically so cards never tear mid-stream.
    const chunks: string[] = [];
    for (const part of plan.text.split(/(\n+)/)) {
      if (!part) continue;
      if (part.startsWith('\n') || part.trimStart().startsWith('{"type":')) {
        chunks.push(part);
      } else {
        for (let i = 0; i < part.length; i += 26) {
          chunks.push(part.slice(i, i + 26));
        }
      }
    }
    let acc = '';
    for (const chunk of chunks) {
      await sleep(10, opts.signal);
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
